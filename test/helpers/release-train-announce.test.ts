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

import { describe, it, expect, Mock, beforeEach, mock } from 'bun:test';
import { setupMocks } from '../setup';

setupMocks();

const { releaseTrainAnnounce } = await import('../../src/helpers/release-train-announce');
const { octokit } = await import('../../src/octokit');

const state = {
  shouldDeploy: true,
  trainAhead: 'arrived',
  version: 'sha-2',
  previousSha: 'prev-sha',
  description: '#101, #102',
  slackChannel: '',
  passengers: [],
  pendingPrs: [
    { pr: 101, sha: 'sha-1' },
    { pr: 102, sha: 'sha-2' },
    { pr: 103, sha: 'sha-3' }
  ],
  pendingShas: ['sha-1', 'sha-2', 'sha-3']
};

describe('release-train-announce', () => {
  beforeEach(() => {
    mock.clearAllMocks();
    (octokit.issues.listComments as unknown as Mock<any>).mockImplementation(async () => ({
      data: [{ id: 5, user: { type: 'Bot' }, body: '<!-- release-train-status -->\nOld' }]
    }));
  });

  it('marks passengers on the train as departed and newer ones as queued', async () => {
    await releaseTrainAnnounce({ train_state: JSON.stringify(state), slack_token: '' });

    expect(octokit.issues.updateComment).toHaveBeenCalledTimes(3);
    const bodies = (octokit.issues.updateComment as unknown as Mock<any>).mock.calls.map((call: any[]) => call[0].body as string);
    expect(bodies.filter(body => body.includes('Departed'))).toHaveLength(2);
    expect(bodies.filter(body => body.includes('Queued'))).toHaveLength(1);
  });

  it('does nothing when the train is not leaving', async () => {
    await releaseTrainAnnounce({ train_state: JSON.stringify({ ...state, shouldDeploy: false }), slack_token: '' });

    expect(octokit.issues.updateComment).not.toHaveBeenCalled();
  });
});
