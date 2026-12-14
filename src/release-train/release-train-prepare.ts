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
import { getReleaseTrainCandidates, releaseDescription, selectVersionWithImage, shortSha } from './release-train';
import { openChannel, postToChannel } from './release-train-slack';

export type PrepareTrain = {
  image?: string;
  branch?: string;
  environment?: string;
  maxTrainDurationHours?: number;
  slackToken?: string;
  slackTeamId?: string;
  channelPrefix?: string;
  additionalSlackUserIds?: string[];
  targetUrl?: string;
};

export const prepareTrain = async (inputs: PrepareTrain) => {
  const environment = inputs.environment ?? 'production';
  const candidates = await getReleaseTrainCandidates({
    environment,
    maxTrainDurationHours: inputs.maxTrainDurationHours ?? 3,
    branch: inputs.branch
  });

  const state = {
    shouldDeploy: false,
    trainAhead: candidates.trainAhead,
    version: '',
    previousSha: candidates.lastTriggeredSha,
    description: '',
    slackChannel: '',
    passengers: [] as { pr: number; login?: string; email?: string; slackId?: string }[],
    pendingPrs: candidates.pendingPrs,
    pendingShas: candidates.pendingShas
  };

  if (candidates.trainAhead === 'stalled' && inputs.slackToken && candidates.slackChannel) {
    await postToChannel(
      inputs.slackToken,
      candidates.slackChannel,
      [
        `:warning: The release train for \`${shortSha(candidates.lastTriggeredSha)}\` left ${candidates.minutesSinceDeparture} minutes ago and has neither arrived nor crashed, so the next release train is waiting behind it.`,
        'Mark it arrived or crashed to let the next release train leave.'
      ].join('\n')
    );
  }

  if (candidates.trainAhead !== 'arrived') return JSON.stringify(state);
  if (!inputs.image) {
    core.info('No image template provided, so no version was selected.');
    return JSON.stringify(state);
  }

  const version = await selectVersionWithImage({ commits: candidates.pendingCommits, image: inputs.image });
  if (!version) return JSON.stringify(state);

  state.version = version;
  state.description = await releaseDescription({ previousSha: candidates.lastTriggeredSha, version });

  if (inputs.slackToken) {
    const { channel, passengers } = await openChannel({
      token: inputs.slackToken,
      teamId: inputs.slackTeamId,
      additionalSlackUserIds: inputs.additionalSlackUserIds,
      channelPrefix: inputs.channelPrefix,
      sha: version,
      prNumbers: candidates.pendingPrs.map(({ pr }) => pr),
      runId: context.runId
    });
    state.slackChannel = channel;
    state.passengers = passengers;
  }

  const { data } = await octokit.repos.createDeployment({
    ref: version,
    environment,
    auto_merge: false,
    required_contexts: [],
    payload: { slack_channel: state.slackChannel },
    ...context.repo
  });
  const deployment_id = 'ref' in data ? data.id : undefined;
  if (deployment_id) {
    await octokit.repos.createDeploymentStatus({
      deployment_id,
      state: 'success',
      description: 'The release train has left the station!',
      target_url: inputs.targetUrl,
      ...context.repo
    });
  }

  state.shouldDeploy = true;
  core.info(`Release train for ${shortSha(version)} is ready to leave with ${candidates.pendingPrs.length} passenger(s).`);
  return JSON.stringify(state);
};
