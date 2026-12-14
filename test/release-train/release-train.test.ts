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

const { getReleaseTrainCandidates, releaseDescription } = await import('../../src/release-train/release-train');
const { octokit } = await import('../../src/octokit');
const { context } = await import('@actions/github');

const deployment = (created_at: string) => ({ id: 123, sha: 'last-sha', created_at, payload: JSON.stringify({ slack_channel: 'C123' }) });

const mockCommits = () => {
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
};

describe('getReleaseTrainCandidates', () => {
  beforeEach(() => {
    mock.clearAllMocks();
    mockCommits();
  });

  it('returns pending commits when the last train arrived', async () => {
    (octokit.repos.listDeployments as unknown as Mock<any>).mockImplementation(async () => ({
      data: [deployment(new Date().toISOString())]
    }));
    (octokit.repos.listDeploymentStatuses as unknown as Mock<any>).mockImplementation(async () => ({
      data: [{ state: 'success' }, { state: 'success' }]
    }));

    const result = await getReleaseTrainCandidates({});

    expect(result.trainAhead).toBe('arrived');
    expect(result.lastTriggeredSha).toBe('last-sha');
    expect(result.slackChannel).toBe('C123');
    expect(result.pendingShas).toEqual(['sha-1', 'sha-2']);
    expect(result.pendingPrs).toEqual([
      { pr: 101, sha: 'sha-1' },
      { pr: 102, sha: 'sha-2' }
    ]);
    expect(result.commitsInReverseChronologicalOrder).toBe('sha-2 sha-1');
  });

  it('compares against the given branch', async () => {
    (octokit.repos.listDeployments as unknown as Mock<any>).mockImplementation(async () => ({
      data: [deployment(new Date().toISOString())]
    }));
    (octokit.repos.listDeploymentStatuses as unknown as Mock<any>).mockImplementation(async () => ({
      data: [{ state: 'success' }, { state: 'success' }]
    }));

    await getReleaseTrainCandidates({ branch: 'trunk' });

    expect(octokit.repos.compareCommitsWithBasehead).toHaveBeenCalledWith({
      basehead: 'last-sha...trunk',
      per_page: 100,
      ...context.repo
    });
  });

  it('reports a crashed train ahead', async () => {
    (octokit.repos.listDeployments as unknown as Mock<any>).mockImplementation(async () => ({
      data: [deployment(new Date().toISOString())]
    }));
    (octokit.repos.listDeploymentStatuses as unknown as Mock<any>).mockImplementation(async () => ({ data: [{ state: 'failure' }] }));

    expect((await getReleaseTrainCandidates({})).trainAhead).toBe('crashed');
  });

  it('reports a running train ahead', async () => {
    (octokit.repos.listDeployments as unknown as Mock<any>).mockImplementation(async () => ({
      data: [deployment(new Date().toISOString())]
    }));
    (octokit.repos.listDeploymentStatuses as unknown as Mock<any>).mockImplementation(async () => ({ data: [{ state: 'success' }] }));

    expect((await getReleaseTrainCandidates({})).trainAhead).toBe('running');
  });

  it('reports a stalled train ahead', async () => {
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString();
    (octokit.repos.listDeployments as unknown as Mock<any>).mockImplementation(async () => ({ data: [deployment(fourHoursAgo)] }));
    (octokit.repos.listDeploymentStatuses as unknown as Mock<any>).mockImplementation(async () => ({ data: [{ state: 'success' }] }));

    expect((await getReleaseTrainCandidates({})).trainAhead).toBe('stalled');
  });
});

describe('releaseDescription', () => {
  it('lists every pull request without truncating a typical release train', async () => {
    const commits = Array.from({ length: 40 }, (_, index) => ({
      sha: `sha-${index}`,
      commit: { message: `feat: change (#${100 + index})` }
    }));
    (octokit.repos.compareCommitsWithBasehead as unknown as Mock<any>).mockImplementation(async () => ({
      data: { status: 'ahead', total_commits: commits.length, commits }
    }));

    const result = await releaseDescription({ previousSha: 'last-sha', version: 'sha-39' });

    expect(result).toBe(commits.map((_, index) => `#${100 + index}`).join(', '));
    expect(result.length).toBeGreaterThan(50);
  });
});
