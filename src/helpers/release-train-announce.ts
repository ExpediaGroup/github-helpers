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
import { shortSha } from '../utils/release-train';
import { updateTrainStatusIfPresent } from '../utils/release-train-comment';
import { announceTrain } from '../utils/release-train-slack';

export class ReleaseTrainAnnounce extends HelperInputs {
  train_state = '';
  slack_token = '';
  declare spinnaker_url?: string;
}

type TrainState = {
  shouldDeploy: boolean;
  version: string;
  previousSha: string;
  description: string;
  slackChannel: string;
  passengers: { pr: number; login?: string; email?: string; slackId?: string }[];
  pendingPrs: { pr: number; sha: string }[];
  pendingShas: string[];
};

export const releaseTrainAnnounce = async ({ train_state, slack_token, spinnaker_url }: ReleaseTrainAnnounce) => {
  const state = JSON.parse(train_state) as TrainState;
  if (!state.shouldDeploy) return '';

  await announceTrain({
    token: slack_token,
    channel: state.slackChannel,
    sha: state.version,
    previousSha: state.previousSha,
    passengers: state.passengers,
    spinnakerUrl: spinnaker_url
  });

  const departedIndex = state.pendingShas.indexOf(state.version);
  for (const { pr, sha } of state.pendingPrs) {
    const passengers = state.description ? ` with ${state.description}` : '';
    const body =
      state.pendingShas.indexOf(sha) <= departedIndex
        ? `🚄 Departed on the release train for \`${shortSha(state.version)}\`${passengers}.`
        : `🚄 Queued behind the release train for \`${shortSha(state.version)}\`, which just left. It leaves on the next release train.`;
    await updateTrainStatusIfPresent({ issue_number: pr, body });
  }

  return '';
};
