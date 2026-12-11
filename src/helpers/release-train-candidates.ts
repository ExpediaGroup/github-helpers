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
import { getReleaseTrainCandidates } from '../utils/release-train';

export class ReleaseTrainCandidates extends HelperInputs {
  declare environment?: string;
  declare max_train_duration_hours?: string;
  declare branch?: string;
}

export const releaseTrainCandidates = async ({
  environment = 'production',
  max_train_duration_hours = '3',
  branch
}: ReleaseTrainCandidates) => {
  const candidates = await getReleaseTrainCandidates({
    environment,
    maxTrainDurationHours: Number(max_train_duration_hours),
    branch
  });

  return JSON.stringify({
    trainAhead: candidates.trainAhead,
    lastTriggeredSha: candidates.lastTriggeredSha,
    minutesSinceDeparture: candidates.minutesSinceDeparture,
    slackChannel: candidates.slackChannel,
    pendingShas: candidates.pendingShas,
    pendingPrs: candidates.pendingPrs,
    commitsInReverseChronologicalOrder: candidates.commitsInReverseChronologicalOrder
  });
};
