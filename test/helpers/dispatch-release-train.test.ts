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

import { describe, it, expect, beforeEach, mock } from 'bun:test';
import { setupMocks } from '../setup';

setupMocks();

const { dispatchReleaseTrain } = await import('../../src/helpers/dispatch-release-train');
const { octokit } = await import('../../src/octokit');
const { context } = await import('@actions/github');

describe('dispatch-release-train', () => {
  beforeEach(() => {
    mock.clearAllMocks();
  });

  it('dispatches a release train event by default', async () => {
    await dispatchReleaseTrain({});

    expect(octokit.repos.createDispatchEvent).toHaveBeenCalledWith({
      event_type: 'release_train',
      ...context.repo
    });
  });

  it('dispatches a custom event type', async () => {
    await dispatchReleaseTrain({ event_type: 'other_train' });

    expect(octokit.repos.createDispatchEvent).toHaveBeenCalledWith({
      event_type: 'other_train',
      ...context.repo
    });
  });
});
