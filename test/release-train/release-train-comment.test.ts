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

const { updateTrainStatusIfPresent, upsertTrainStatus } = await import('../../src/release-train/release-train-comment');
const { octokit } = await import('../../src/octokit');
const { context } = await import('@actions/github');

const marker = '<!-- release-train-status -->';

describe('release-train-comment', () => {
  beforeEach(() => {
    mock.clearAllMocks();
  });

  it('creates a comment when none exists', async () => {
    (octokit.issues.listComments as unknown as Mock<any>).mockImplementation(async () => ({ data: [] }));

    await upsertTrainStatus({ issue_number: 7, body: 'Deployed' });

    expect(octokit.issues.createComment).toHaveBeenCalledWith({
      issue_number: 7,
      body: `${marker}\nDeployed`,
      ...context.repo
    });
  });

  it('updates an existing bot comment', async () => {
    (octokit.issues.listComments as unknown as Mock<any>).mockImplementation(async () => ({
      data: [{ id: 55, user: { type: 'Bot' }, body: `${marker}\nOld` }]
    }));

    await upsertTrainStatus({ issue_number: 7, body: 'New' });

    expect(octokit.issues.updateComment).toHaveBeenCalledWith({
      comment_id: 55,
      body: `${marker}\nNew`,
      ...context.repo
    });
    expect(octokit.issues.createComment).not.toHaveBeenCalled();
  });

  it('does not create a comment when updating only', async () => {
    (octokit.issues.listComments as unknown as Mock<any>).mockImplementation(async () => ({ data: [] }));

    await updateTrainStatusIfPresent({ issue_number: 7, body: 'New' });

    expect(octokit.issues.createComment).not.toHaveBeenCalled();
  });
});
