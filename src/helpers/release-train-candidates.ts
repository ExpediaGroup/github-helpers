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

import { HelperInputs } from '../types/generated';
import { context } from '@actions/github';
import { octokit } from '../octokit';

export class ReleaseTrainCandidates extends HelperInputs {
  declare environment?: string;
  declare max_train_duration_hours?: string;
  declare branch?: string;
}

type Commit = { sha: string; commit: { message: string } };

const prNumberOf = (commit: Commit) => Number(commit.commit.message.match(/\(#(\d+)\)/)?.[1]) || undefined;

const trainChannelOf = (deployment: { payload?: unknown }) => {
  const payload = typeof deployment?.payload === 'string' ? JSON.parse(deployment.payload || '{}') : deployment?.payload;
  return (payload as { slack_channel?: string } | undefined)?.slack_channel || undefined;
};

export const releaseTrainCandidates = async ({
  environment = 'production',
  max_train_duration_hours = '3',
  branch
}: ReleaseTrainCandidates) => {
  const baseBranch = branch || (context.payload.repository as { default_branch?: string } | undefined)?.default_branch || 'main';
  const { data: deployments } = await octokit.repos.listDeployments({
    environment,
    per_page: 50,
    ...context.repo
  });

  const lastTriggeredSha = deployments[0]?.sha;
  let trainAhead = 'arrived';
  let minutesSinceDeparture = 0;
  let slackChannel: string | undefined;

  if (deployments[0]) {
    const { data: statuses } = await octokit.repos.listDeploymentStatuses({
      deployment_id: deployments[0].id,
      per_page: 100,
      ...context.repo
    });
    const hasArrived = statuses.length > 1;
    minutesSinceDeparture = Math.round((Date.now() - Date.parse(deployments[0].created_at)) / 6e4);
    slackChannel = trainChannelOf(deployments[0]);
    const state = statuses[0]?.state ?? '';
    if (['failure', 'pending'].includes(state)) {
      trainAhead = 'crashed';
    } else if (!hasArrived && minutesSinceDeparture < Number(max_train_duration_hours) * 60) {
      trainAhead = 'running';
    } else if (!hasArrived) {
      trainAhead = 'stalled';
    }
  }

  const commitsSince = async (base: string) => {
    try {
      const { data } = await octokit.repos.compareCommitsWithBasehead({
        basehead: `${base}...${baseBranch}`,
        per_page: 100,
        ...context.repo
      });
      const status = data.status ?? '';
      const isComplete = data.commits.length === data.total_commits;
      return ['ahead', 'identical'].includes(status) && isComplete ? (data.commits as Commit[]) : undefined;
    } catch {
      return undefined;
    }
  };

  const recentCommits = async () => {
    const { data } = await octokit.repos.listCommits({
      sha: baseBranch,
      per_page: 50,
      ...context.repo
    });
    return (data as Commit[]).reverse();
  };

  const pendingCommits: Commit[] = (lastTriggeredSha ? await commitsSince(lastTriggeredSha) : undefined) ?? (await recentCommits());
  const pendingShas = pendingCommits.map(({ sha }) => sha);

  return JSON.stringify({
    trainAhead,
    lastTriggeredSha: lastTriggeredSha ?? '',
    minutesSinceDeparture,
    slackChannel: slackChannel ?? '',
    pendingShas,
    pendingPrs: pendingCommits.map(commit => ({ pr: prNumberOf(commit), sha: commit.sha })).filter(({ pr }) => pr),
    commitsInReverseChronologicalOrder: [...pendingShas].reverse().join(' ')
  });
};
