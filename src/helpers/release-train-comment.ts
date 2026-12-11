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
import { updateTrainStatusIfPresent, upsertTrainStatus } from '../utils/release-train-comment';

export class ReleaseTrainComment extends HelperInputs {
  pull_number = '';
  body = '';
  declare mode?: string;
  declare marker?: string;
}

export const releaseTrainComment = async ({ pull_number, body, mode = 'upsert', marker }: ReleaseTrainComment) => {
  const status = { issue_number: Number(pull_number), body, marker };
  if (mode === 'update') return updateTrainStatusIfPresent(status);
  return upsertTrainStatus(status);
};
