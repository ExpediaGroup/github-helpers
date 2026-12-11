/*
Copyright 2021 Expedia, Inc.
Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at
    https://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import * as core from '@actions/core';
import { HelperInputs } from '../types/generated';
import { context } from '@actions/github';
import { octokit } from '../octokit';

export class ReleaseTrainSlack extends HelperInputs {
  operation = '';
  slack_token = '';
  declare channel?: string;
  declare channel_prefix?: string;
  declare sha?: string;
  declare previous_sha?: string;
  declare pr_numbers?: string;
  declare passengers?: string;
  declare slack_team_id?: string;
  declare sre_agent_slack_id?: string;
  declare analysis_prompt?: string;
  declare text?: string;
  declare spinnaker_url?: string;
}

type Passenger = { pr: number; login?: string; email?: string; slackId?: string };
type SlackUser = { type?: string; login: string; id?: number };

const shortSha = (sha: string) => sha.slice(0, 7);

const slackApi = async (token: string, method: string, params: Record<string, string>) => {
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams(params)
  });
  const data = (await response.json()) as { ok: boolean; error?: string; channel?: { id: string }; user?: { id: string } };
  if (!data.ok) {
    const error = new Error(`Slack ${method} failed: ${data.error}`) as Error & { slackError?: string };
    error.slackError = data.error;
    throw error;
  }
  return data;
};

const isBot = (user: SlackUser) => user.type === 'Bot' || user.login.startsWith('s-');

const passengerOf = async (token: string, pr: number): Promise<Passenger> => {
  let login: string | undefined;
  let email: string | undefined;
  try {
    const { data } = await octokit.pulls.get({ pull_number: pr, ...context.repo });
    const pullRequest = data as { user: SlackUser; merged_by?: SlackUser | null };
    const passenger = isBot(pullRequest.user) ? (pullRequest.merged_by ?? pullRequest.user) : pullRequest.user;
    login = passenger.login;
    const { data: user } = await octokit.users.getByUsername({ username: login });
    if (!user.email) return { pr, login };
    email = user.email;
    const { user: slackUser } = await slackApi(token, 'users.lookupByEmail', { email });
    return { pr, login, email, slackId: slackUser?.id };
  } catch (error) {
    core.warning(`Could not find the Slack user for the passenger of #${pr}: ${(error as Error).message}`);
    return { pr, login, email };
  }
};

const createChannel = async (token: string, teamId: string, name: string) => {
  try {
    const { channel } = await slackApi(token, 'conversations.create', { name, team_id: teamId });
    return channel?.id;
  } catch (error) {
    if ((error as { slackError?: string }).slackError !== 'name_taken') throw error;
    const { channel } = await slackApi(token, 'conversations.create', {
      name: `${name.slice(0, 70)}-${context.runId}`.slice(0, 80),
      team_id: teamId
    });
    return channel?.id;
  }
};

const postToChannel = async (token: string, channel: string, text: string) => {
  try {
    await slackApi(token, 'chat.postMessage', { channel, text, unfurl_links: 'false' });
  } catch (error) {
    core.warning(`Could not post to the release train Slack channel: ${(error as Error).message}`);
  }
};

const open = async ({
  slack_token,
  slack_team_id = '',
  sre_agent_slack_id,
  channel_prefix = 'release',
  sha,
  pr_numbers
}: ReleaseTrainSlack) => {
  const names = JSON.parse(pr_numbers || '[]') as number[];
  const passengers = await Promise.all(names.map(pr => passengerOf(slack_token, pr)));
  const channel = await createChannel(
    slack_token,
    slack_team_id,
    `${channel_prefix}-${context.repo.repo}-${shortSha(sha ?? '')}`.toLowerCase().slice(0, 80)
  );
  if (!channel) return JSON.stringify({ channel: '', passengers });
  const invitees = [...new Set([...passengers.map(({ slackId }) => slackId), sre_agent_slack_id].filter(Boolean))];
  if (invitees.length) {
    await slackApi(slack_token, 'conversations.invite', { channel, users: invitees.join(','), force: 'true' }).catch(error =>
      core.warning((error as Error).message)
    );
  }
  return JSON.stringify({ channel, passengers });
};

const announce = async ({ slack_token, channel, sha = '', previous_sha, passengers, spinnaker_url }: ReleaseTrainSlack) => {
  if (!channel) return;
  const repoUrl = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}`;
  const people = JSON.parse(passengers || '[]') as Passenger[];
  const passengerList = people.length
    ? people
        .map(({ pr, login, slackId }) => `• <${repoUrl}/pull/${pr}|#${pr}>${slackId ? ` <@${slackId}>` : login ? ` @${login}` : ''}`)
        .join('\n')
    : '• none found';
  const changes = previous_sha ? `<${repoUrl}/compare/${previous_sha}...${sha}|Changes>` : `<${repoUrl}/commit/${sha}|Commit>`;
  await postToChannel(
    slack_token,
    channel,
    [
      `:bullettrain_front: *The release train for \`${shortSha(sha)}\` has left the station*`,
      '*Passengers:*',
      passengerList,
      `${spinnaker_url ? `<${spinnaker_url}|Spinnaker> · ` : ''}${changes}`,
      '',
      'This channel follows the release until the release train arrives. Once the whole release has finished, the SRE agent analyzes it here, then the channel is archived. If the release train crashes, the crash is posted here.'
    ].join('\n')
  );
};

const analysis = async ({ slack_token, channel, sha = '', analysis_prompt, sre_agent_slack_id = '' }: ReleaseTrainSlack) => {
  if (!channel) return;
  const prompt = (analysis_prompt ?? '')
    .replaceAll('{sha}', sha)
    .replaceAll('{short_sha}', shortSha(sha))
    .replaceAll('{repo}', context.repo.repo)
    .replaceAll('{sre_agent_slack_id}', sre_agent_slack_id);
  if (prompt) await postToChannel(slack_token, channel, prompt.slice(0, 3000));
};

const archive = async ({ slack_token, channel }: ReleaseTrainSlack) => {
  if (!channel) return;
  try {
    await slackApi(slack_token, 'conversations.archive', { channel });
  } catch (error) {
    if ((error as { slackError?: string }).slackError !== 'already_archived') {
      core.warning(`Could not archive the release train Slack channel: ${(error as Error).message}`);
    }
  }
};

export const releaseTrainSlack = async (inputs: ReleaseTrainSlack): Promise<string> => {
  switch (inputs.operation) {
    case 'open':
      return open(inputs);
    case 'announce':
      await announce(inputs);
      return '';
    case 'analysis':
      await analysis(inputs);
      return '';
    case 'archive':
      await archive(inputs);
      return '';
    case 'post':
      if (inputs.channel && inputs.text) await postToChannel(inputs.slack_token, inputs.channel, inputs.text);
      return '';
    default:
      core.setFailed(`Unknown release-train-slack operation: ${inputs.operation}`);
      return '';
  }
};
