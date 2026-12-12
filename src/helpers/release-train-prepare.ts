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
import { HelperInputs } from '../types/generated';
import { octokit } from '../octokit';
import { getReleaseTrainCandidates, releaseDescription, selectVersionWithImage, shortSha } from '../utils/release-train';
import { openChannel, parseSlackUserIds, postToChannel } from '../utils/release-train-slack';

export class ReleaseTrainPrepare extends HelperInputs {
  declare image?: string;
  declare branch?: string;
  declare environment?: string;
  declare max_train_duration_hours?: string;
  declare slack_token?: string;
  declare slack_team_id?: string;
  declare channel_prefix?: string;
  declare additional_slack_user_ids?: string;
  declare target_url?: string;
}

export const releaseTrainPrepare = async (inputs: ReleaseTrainPrepare) => {
  const environment = inputs.environment ?? 'production';
  const candidates = await getReleaseTrainCandidates({
    environment,
    maxTrainDurationHours: Number(inputs.max_train_duration_hours ?? 3),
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

  if (candidates.trainAhead === 'stalled' && inputs.slack_token && candidates.slackChannel) {
    await postToChannel(
      inputs.slack_token,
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

  if (inputs.slack_token) {
    const { channel, passengers } = await openChannel({
      token: inputs.slack_token,
      teamId: inputs.slack_team_id,
      additionalSlackUserIds: parseSlackUserIds(inputs.additional_slack_user_ids),
      channelPrefix: inputs.channel_prefix,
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
      target_url: inputs.target_url,
      ...context.repo
    });
  }

  state.shouldDeploy = true;
  core.info(`Release train for ${shortSha(version)} is ready to leave with ${candidates.pendingPrs.length} passenger(s).`);
  return JSON.stringify(state);
};
