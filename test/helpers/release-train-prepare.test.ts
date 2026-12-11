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

const execGetExecOutput = mock(async () => ({ exitCode: 0, stdout: '', stderr: '' }));
mock.module('@actions/exec', () => ({ getExecOutput: execGetExecOutput }));

const { releaseTrainPrepare } = await import('../../src/helpers/release-train-prepare');
const { octokit } = await import('../../src/octokit');
const { context } = await import('@actions/github');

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
    (octokit.repos.createDeployment as unknown as Mock<any>).mockImplementation(async () => ({ data: { ref: 'sha-2', id: 9 } }));
    (octokit.repos.createDeploymentStatus as unknown as Mock<any>).mockImplementation(async () => ({ data: {} }));
    (execGetExecOutput as unknown as Mock<any>).mockImplementation(async () => ({ exitCode: 0, stdout: '', stderr: '' }));
  });

  it('selects the newest commit with an image', async () => {
    arrived();
    statuses([{ state: 'success' }, { state: 'success' }]);
    commits();

    const result = JSON.parse(await releaseTrainPrepare({ image: 'host/lib/{repo}:{sha}' })) as any;

    expect(result.shouldDeploy).toBe(true);
    expect(result.trainAhead).toBe('arrived');
    expect(result.version).toBe('sha-2');
    expect(result.description).toBe('#101, #102');
    expect(result.previousSha).toBe('prev-sha');
    expect(execGetExecOutput).toHaveBeenCalled();
    const [command, args] = (execGetExecOutput as unknown as Mock<any>).mock.calls[0] ?? [];
    expect(command).toBe('docker');
    expect(args).toEqual(['manifest', 'inspect', 'host/lib/repo:sha-2']);
    expect(octokit.repos.createDeployment).toHaveBeenCalledWith({
      ref: 'sha-2',
      environment: 'production',
      auto_merge: false,
      required_contexts: [],
      payload: { slack_channel: '' },
      ...context.repo
    });
  });

  it('does not deploy when no commit has an image', async () => {
    arrived();
    statuses([{ state: 'success' }, { state: 'success' }]);
    commits();
    (execGetExecOutput as unknown as Mock<any>).mockImplementation(async () => ({ exitCode: 1, stdout: '', stderr: 'no such manifest' }));

    const result = JSON.parse(await releaseTrainPrepare({ image: 'host/lib/{repo}:{sha}' })) as any;

    expect(result.shouldDeploy).toBe(false);
    expect(result.version).toBe('');
  });

  it('does not deploy while the previous train is running', async () => {
    arrived();
    statuses([{ state: 'success' }]);
    commits();

    const result = JSON.parse(await releaseTrainPrepare({ image: 'host/lib/{repo}:{sha}' })) as any;

    expect(result.trainAhead).toBe('running');
    expect(result.shouldDeploy).toBe(false);
  });
});
