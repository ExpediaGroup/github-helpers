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

const { prepareTrain } = await import('../../src/release-train/release-train-prepare');
const { octokit } = await import('../../src/octokit');
const { context } = await import('@actions/github');

const slackFetch = () =>
  mock(async (url: string) => {
    const method = String(url).split('/api/')[1] ?? '';
    if (method === 'users.lookupByEmail') return { json: async () => ({ ok: true, user: { id: 'USLACK' } }) };
    if (method === 'conversations.create') return { json: async () => ({ ok: true, channel: { id: 'C9' } }) };
    return { json: async () => ({ ok: true }) };
  }) as unknown as typeof fetch;

const deployment = (created_at: string) => ({ id: 123, sha: 'prev-sha', created_at, payload: JSON.stringify({ slack_channel: 'C1' }) });

const arrived = () =>
  (octokit.repos.listDeployments as unknown as Mock<any>).mockImplementation(async () => ({
    data: [deployment(new Date().toISOString())]
  }));
const statuses = (data: unknown[]) =>
  (octokit.repos.listDeploymentStatuses as unknown as Mock<any>).mockImplementation(async () => ({ data }));
const commits = () =>
  (octokit.repos.compareCommitsWithBasehead as unknown as Mock<any>).mockImplementation(async () => ({
    data: {
      status: 'ahead',
      total_commits: 2,
      commits: [
        { sha: 'sha-1', commit: { message: 'feat: one (#101)' } },
        { sha: 'sha-2', commit: { message: 'fix: two (#102)' } }
      ]
    }
  }));

describe('release-train-prepare', () => {
  beforeEach(() => {
    mock.clearAllMocks();
    globalThis.fetch = slackFetch();
    (octokit.pulls.get as unknown as Mock<any>).mockImplementation(async () => ({ data: { user: { type: 'User', login: 'alice' } } }));
    (octokit.users.getByUsername as unknown as Mock<any>).mockImplementation(async () => ({ data: { email: 'alice@example.com' } }));
    (octokit.repos.createDeployment as unknown as Mock<any>).mockImplementation(async () => ({ data: { ref: 'sha-2', id: 9 } }));
    (octokit.repos.createDeploymentStatus as unknown as Mock<any>).mockImplementation(async () => ({ data: {} }));
  });

  it('deploys the version the caller selected', async () => {
    arrived();
    statuses([{ state: 'success' }, { state: 'success' }]);
    commits();

    const result = JSON.parse(await prepareTrain({ version: 'sha-2' })) as any;

    expect(result.shouldDeploy).toBe(true);
    expect(result.trainAhead).toBe('arrived');
    expect(result.version).toBe('sha-2');
    expect(result.description).toBe('#101, #102');
    expect(result.previousSha).toBe('prev-sha');
    expect(octokit.repos.createDeployment).toHaveBeenCalledWith({
      ref: 'sha-2',
      environment: 'production',
      auto_merge: false,
      required_contexts: [],
      payload: { slack_channel: '' },
      ...context.repo
    });
  });

  it('lists only the passengers the caller selected', async () => {
    arrived();
    statuses([{ state: 'success' }, { state: 'success' }]);
    commits();

    const result = JSON.parse(await prepareTrain({ version: 'sha-2', prNumbers: [102], slackToken: 'token' })) as any;

    expect(result.passengers.map(({ pr }: { pr: number }) => pr)).toEqual([102]);
  });

  it('lists every pending pull request as a passenger when none are selected', async () => {
    arrived();
    statuses([{ state: 'success' }, { state: 'success' }]);
    commits();

    const result = JSON.parse(await prepareTrain({ version: 'sha-2', slackToken: 'token' })) as any;

    expect(result.passengers.map(({ pr }: { pr: number }) => pr)).toEqual([101, 102]);
  });

  it('does not deploy when no version is provided', async () => {
    arrived();
    statuses([{ state: 'success' }, { state: 'success' }]);
    commits();

    const result = JSON.parse(await prepareTrain({})) as any;

    expect(result.shouldDeploy).toBe(false);
    expect(result.version).toBe('');
  });

  it('does not deploy while the previous train is running', async () => {
    arrived();
    statuses([{ state: 'success' }]);
    commits();

    const result = JSON.parse(await prepareTrain({ version: 'sha-2' })) as any;

    expect(result.trainAhead).toBe('running');
    expect(result.shouldDeploy).toBe(false);
  });
});
