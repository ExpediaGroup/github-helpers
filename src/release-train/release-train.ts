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
import * as exec from '@actions/exec';
import { context } from '@actions/github';
import { octokit } from '../octokit';

export type ReleaseTrainCommit = { sha: string; commit: { message: string } };
export type ReleaseTrainPassenger = { pr: number; login?: string; email?: string; slackId?: string };
export type TrainAhead = 'arrived' | 'running' | 'crashed' | 'stalled';

export type ReleaseTrainCandidates = {
  trainAhead: TrainAhead;
  lastTriggeredSha: string;
  minutesSinceDeparture: number;
  slackChannel: string;
  pendingCommits: ReleaseTrainCommit[];
  pendingShas: string[];
  pendingPrs: { pr: number; sha: string }[];
  commitsInReverseChronologicalOrder: string;
};

export const shortSha = (sha: string) => sha.slice(0, 7);

export const prNumberOf = (commit: ReleaseTrainCommit) => Number(commit.commit.message.match(/\(#(\d+)\)/)?.[1]) || undefined;

export const trainChannelOf = (deployment: { payload?: unknown } | undefined) => {
  const payload = typeof deployment?.payload === 'string' ? JSON.parse(deployment.payload || '{}') : deployment?.payload;
  return (payload as { slack_channel?: string } | undefined)?.slack_channel || undefined;
};

const commitsSince = async (base: string, branch: string) => {
  try {
    const { data } = await octokit.repos.compareCommitsWithBasehead({
      basehead: `${base}...${branch}`,
      per_page: 100,
      ...context.repo
    });
    const status = data.status ?? '';
    const isComplete = data.commits.length === data.total_commits;
    return ['ahead', 'identical'].includes(status) && isComplete ? (data.commits as ReleaseTrainCommit[]) : undefined;
  } catch {
    return undefined;
  }
};

const recentCommits = async (branch: string) => {
  const { data } = await octokit.repos.listCommits({ sha: branch, per_page: 50, ...context.repo });
  return (data as ReleaseTrainCommit[]).reverse();
};

export const getReleaseTrainCandidates = async ({
  environment = 'production',
  maxTrainDurationHours = 3,
  branch
}: {
  environment?: string;
  maxTrainDurationHours?: number;
  branch?: string;
}): Promise<ReleaseTrainCandidates> => {
  const baseBranch = branch || (context.payload.repository as { default_branch?: string } | undefined)?.default_branch || 'main';
  const { data: deployments } = await octokit.repos.listDeployments({ environment, per_page: 50, ...context.repo });

  const lastTriggeredSha = deployments[0]?.sha;
  let trainAhead: TrainAhead = 'arrived';
  let minutesSinceDeparture = 0;
  let slackChannel = '';

  if (deployments[0]) {
    const { data: statuses } = await octokit.repos.listDeploymentStatuses({
      deployment_id: deployments[0].id,
      per_page: 100,
      ...context.repo
    });
    const hasArrived = statuses.length > 1;
    minutesSinceDeparture = Math.round((Date.now() - Date.parse(deployments[0].created_at)) / 6e4);
    slackChannel = trainChannelOf(deployments[0]) ?? '';
    const state = statuses[0]?.state ?? '';
    if (['failure', 'pending'].includes(state)) {
      trainAhead = 'crashed';
    } else if (!hasArrived && minutesSinceDeparture < maxTrainDurationHours * 60) {
      trainAhead = 'running';
    } else if (!hasArrived) {
      trainAhead = 'stalled';
    }
  }

  const pendingCommits: ReleaseTrainCommit[] =
    (lastTriggeredSha ? await commitsSince(lastTriggeredSha, baseBranch) : undefined) ?? (await recentCommits(baseBranch));
  const pendingShas = pendingCommits.map(({ sha }) => sha);

  return {
    trainAhead,
    lastTriggeredSha: lastTriggeredSha ?? '',
    minutesSinceDeparture,
    slackChannel,
    pendingCommits,
    pendingShas,
    pendingPrs: pendingCommits
      .map(commit => ({ pr: prNumberOf(commit), sha: commit.sha }))
      .filter((entry): entry is { pr: number; sha: string } => entry.pr !== undefined),
    commitsInReverseChronologicalOrder: [...pendingShas].reverse().join(' ')
  };
};

export const selectVersionWithImage = async ({ commits, image }: { commits: ReleaseTrainCommit[]; image: string }) => {
  for (const { sha } of [...commits].reverse()) {
    const reference = image.replaceAll('{repo}', context.repo.repo).replaceAll('{sha}', sha);
    const { exitCode, stderr } = await exec.getExecOutput('docker', ['manifest', 'inspect', reference], {
      ignoreReturnCode: true,
      silent: true
    });
    if (exitCode === 0) return sha;
    if (!/no such manifest|manifest unknown/i.test(stderr)) {
      core.setFailed(`Could not check for a docker image for ${sha}: ${stderr.trim()}`);
      return undefined;
    }
  }
  core.info('No new docker image found. Skipping deployment.');
  return undefined;
};

const prNumbersOf = (commits: ReleaseTrainCommit[]) =>
  commits.map(({ commit }) => commit.message.match(/\(#(\d+)\)/)?.[1]).filter(Boolean) as string[];

export const releaseDescription = async ({
  previousSha,
  version,
  maxCharacters = 50
}: {
  previousSha: string;
  version: string;
  maxCharacters?: number;
}) => {
  let commits: ReleaseTrainCommit[] | undefined;
  if (previousSha) {
    try {
      const { data } = await octokit.repos.compareCommitsWithBasehead({
        basehead: `${previousSha}...${version}`,
        per_page: 100,
        ...context.repo
      });
      if (data.status === 'ahead') commits = data.commits as ReleaseTrainCommit[];
    } catch {
      commits = undefined;
    }
  }
  if (!commits) {
    const { data } = await octokit.repos.getCommit({ ref: version, ...context.repo });
    commits = [data as unknown as ReleaseTrainCommit];
  }
  return prNumbersOf(commits).reduce((output, prNumber, index) => {
    if (output.endsWith('...')) return output;
    const next = `${output}${index ? ', ' : ''}#${prNumber}`;
    return next.length > maxCharacters ? `${output}...` : next;
  }, '');
};
