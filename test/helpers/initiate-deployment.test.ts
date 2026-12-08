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

import { describe, it, expect, beforeEach, mock, Mock } from 'bun:test';
import { setupMocks } from '../setup';

setupMocks();

const { DEFAULT_PIPELINE_STATUS } = await import('../../src/constants');
const { initiateDeployment } = await import('../../src/helpers/initiate-deployment');
const { octokit } = await import('../../src/octokit');
const { context } = await import('@actions/github');

const deployment_id = 123;
(octokit.repos.createDeployment as unknown as Mock<any>).mockImplementation(async () => ({
  data: {
    id: deployment_id,
    ref: 'some-ref'
  }
}));

describe('initiateDeployment', () => {
  const sha = 'sha';
  const environment = 'env';
  const description = 'desc';
  const target_url = 'url';
  const auto_merge = false;

  beforeEach(() => {
    mock.clearAllMocks();
  });

  it('should handle non merge queue case', async () => {
    await initiateDeployment({
      sha,
      environment,
      description,
      target_url
    });

    expect(octokit.repos.createDeployment).toHaveBeenCalledWith({
      ref: sha,
      environment,
      auto_merge,
      required_contexts: [],
      ...context.repo
    });
    expect(octokit.repos.createDeploymentStatus).toHaveBeenCalledWith({
      state: 'in_progress',
      deployment_id,
      description,
      target_url,
      ...context.repo
    });
    expect(octokit.repos.listBranches).not.toHaveBeenCalled();
    expect((octokit.repos.createDeployment as unknown as Mock<any>).mock.calls[0]?.[0]).not.toHaveProperty('payload');
  });

  it('should set the deployment payload when provided', async () => {
    await initiateDeployment({
      sha,
      environment,
      description,
      target_url,
      payload: '{"id":"abc123","nested":{"count":1}}'
    });

    expect(octokit.repos.createDeployment).toHaveBeenCalledWith({
      ref: sha,
      environment,
      auto_merge,
      required_contexts: [],
      payload: { id: 'abc123', nested: { count: 1 } },
      ...context.repo
    });
    expect(octokit.repos.createDeploymentStatus).toHaveBeenCalledWith({
      state: 'in_progress',
      deployment_id,
      description,
      target_url,
      ...context.repo
    });
  });

  it('should throw and not create a deployment when payload is invalid JSON', async () => {
    await expect(
      initiateDeployment({
        sha,
        environment,
        payload: 'not json'
      })
    ).rejects.toThrow('payload input must be valid JSON: not json');

    expect(octokit.repos.createDeployment).not.toHaveBeenCalled();
  });

  it('should handle merge queue case', async () => {
    (octokit.repos.listBranches as unknown as Mock<any>).mockImplementation(async ({ page }: { page: number }) =>
      page > 1
        ? { data: [] }
        : {
            data: [
              {
                name: 'some-branch',
                commit: { sha: 'normal sha 1' }
              },
              {
                name: 'gh-readonly-queue/default-branch/pr-123-79a5ad2b1a46f6b5d77e02573937667979635f27',
                commit: { sha: 'merge queue sha 1' }
              },
              {
                name: 'gh-readonly-queue/default-branch/pr-456-79a5ad2b1a46f6b5d77e02573937667979635f27',
                commit: { sha: 'merge queue sha 2' }
              }
            ]
          }
    );
    await initiateDeployment({
      sha,
      environment,
      description,
      target_url,
      merge_queue_enabled: 'true'
    });

    expect(octokit.repos.createDeployment).toHaveBeenCalledWith({
      ref: sha,
      environment,
      auto_merge,
      required_contexts: [],
      ...context.repo
    });
    expect(octokit.repos.createDeploymentStatus).toHaveBeenCalledWith({
      state: 'in_progress',
      deployment_id,
      description,
      target_url,
      ...context.repo
    });
    expect(octokit.repos.createCommitStatus).toHaveBeenCalledWith({
      sha: 'merge queue sha 1',
      context: DEFAULT_PIPELINE_STATUS,
      state: 'pending',
      description,
      target_url,
      ...context.repo
    });
    expect(octokit.repos.createCommitStatus).toHaveBeenCalledWith({
      sha: 'merge queue sha 2',
      context: DEFAULT_PIPELINE_STATUS,
      state: 'pending',
      description,
      target_url,
      ...context.repo
    });
  });
});
