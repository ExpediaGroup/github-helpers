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
import { context } from '@actions/github';
import { octokit } from '../octokit';
import { ReleaseTrainPassenger, shortSha } from './release-train';

type SlackUser = { type?: string; login: string };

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

export const passengerOf = async (token: string, pr: number): Promise<ReleaseTrainPassenger> => {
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

export const parseSlackUserIds = (value?: string) => (value ?? '').split(/[\s,]+/).filter(Boolean);

export const openChannel = async ({
  token,
  teamId = '',
  additionalSlackUserIds = [],
  channelPrefix = 'release',
  sha,
  prNumbers,
  runId
}: {
  token: string;
  teamId?: string;
  additionalSlackUserIds?: string[];
  channelPrefix?: string;
  sha: string;
  prNumbers: number[];
  runId: number;
}) => {
  const passengers = await Promise.all(prNumbers.map(pr => passengerOf(token, pr)));
  try {
    const name = `${channelPrefix}-${context.repo.repo}-${shortSha(sha)}`.toLowerCase().slice(0, 80);
    let channel: string | undefined;
    try {
      channel = (await slackApi(token, 'conversations.create', { name, team_id: teamId })).channel?.id;
    } catch (error) {
      if ((error as { slackError?: string }).slackError !== 'name_taken') throw error;
      channel = (await slackApi(token, 'conversations.create', { name: `${name.slice(0, 70)}-${runId}`.slice(0, 80), team_id: teamId }))
        .channel?.id;
    }
    const invitees = [...new Set([...passengers.map(({ slackId }) => slackId), ...additionalSlackUserIds].filter(Boolean))];
    if (channel && invitees.length) {
      await slackApi(token, 'conversations.invite', { channel, users: invitees.join(','), force: 'true' }).catch(error =>
        core.warning((error as Error).message)
      );
    }
    return { channel: channel ?? '', passengers };
  } catch (error) {
    core.warning(`Could not open the release train Slack channel: ${(error as Error).message}`);
    return { channel: '', passengers };
  }
};

export const postToChannel = async (token: string, channel: string, text: string) => {
  if (!channel) return;
  try {
    await slackApi(token, 'chat.postMessage', { channel, text, unfurl_links: 'false' });
  } catch (error) {
    core.warning(`Could not post to the release train Slack channel: ${(error as Error).message}`);
  }
};

export const archiveChannel = async (token: string, channel: string) => {
  if (!channel) return;
  try {
    await slackApi(token, 'conversations.archive', { channel });
  } catch (error) {
    if ((error as { slackError?: string }).slackError !== 'already_archived') {
      core.warning(`Could not archive the release train Slack channel: ${(error as Error).message}`);
    }
  }
};

export const announceTrain = async ({
  token,
  channel,
  sha,
  previousSha,
  passengers,
  announcement
}: {
  token: string;
  channel: string;
  sha: string;
  previousSha?: string;
  passengers: ReleaseTrainPassenger[];
  announcement?: string;
}) => {
  if (!channel) return;
  const repoUrl = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}`;
  const passengerList = passengers.length
    ? passengers
        .map(({ pr, login, slackId }) => `• <${repoUrl}/pull/${pr}|#${pr}>${slackId ? ` <@${slackId}>` : login ? ` @${login}` : ''}`)
        .join('\n')
    : '• none found';
  const changes = previousSha ? `<${repoUrl}/compare/${previousSha}...${sha}|Changes>` : `<${repoUrl}/commit/${sha}|Commit>`;
  const text = announcement
    ? announcement
        .replaceAll('{sha}', sha)
        .replaceAll('{short_sha}', shortSha(sha))
        .replaceAll('{previous_sha}', previousSha ?? '')
        .replaceAll('{repo}', context.repo.repo)
        .replaceAll('{passengers}', passengerList)
        .replaceAll('{changes}', changes)
    : [
        `:bullettrain_front: *The release train for \`${shortSha(sha)}\` has left the station*`,
        '*Passengers:*',
        passengerList,
        changes,
        '',
        'This channel follows the release until the release train arrives. Once the whole release has finished, the SRE agent analyzes it here, then the channel is archived. If the release train crashes, the crash is posted here.'
      ].join('\n');
  await postToChannel(token, channel, text);
};

export const requestAnalysis = async ({
  token,
  channel,
  sha,
  prompt,
  additionalSlackUserIds = []
}: {
  token: string;
  channel: string;
  sha: string;
  prompt?: string;
  additionalSlackUserIds?: string[];
}) => {
  if (!channel) return;
  const text = (prompt ?? '')
    .replaceAll('{sha}', sha)
    .replaceAll('{short_sha}', shortSha(sha))
    .replaceAll('{repo}', context.repo.repo)
    .replaceAll('{slack_user_ids}', additionalSlackUserIds.map(id => `<@${id}>`).join(' '));
  if (text) await postToChannel(token, channel, text.slice(0, 3000));
};
