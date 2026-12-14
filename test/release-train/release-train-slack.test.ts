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

const { archiveChannel, openChannel, postToChannel, requestAnalysis } = await import('../../src/release-train/release-train-slack');
const { octokit } = await import('../../src/octokit');

const slackResponse = (method: string) => {
  if (method === 'users.lookupByEmail') return { ok: true, user: { id: 'USLACK' } };
  if (method === 'conversations.create') return { ok: true, channel: { id: 'C999' } };
  return { ok: true };
};

const mockFetch = () =>
  mock(async (url: string) => {
    const method = String(url).split('/api/')[1] ?? '';
    return { json: async () => slackResponse(method) };
  }) as unknown as typeof fetch;

const slackCalls = () => (globalThis.fetch as unknown as Mock<any>).mock.calls.map(call => String(call[0]));

describe('release-train-slack', () => {
  beforeEach(() => {
    mock.clearAllMocks();
    globalThis.fetch = mockFetch();
    (octokit.pulls.get as unknown as Mock<any>).mockImplementation(async () => ({ data: { user: { type: 'User', login: 'alice' } } }));
    (octokit.users.getByUsername as unknown as Mock<any>).mockImplementation(async () => ({ data: { email: 'alice@example.com' } }));
  });

  it('opens a channel and invites the passengers and additional users', async () => {
    const result = await openChannel({
      token: 'xoxb',
      teamId: 'T1',
      additionalSlackUserIds: ['UAGENT'],
      sha: 'abcdef12345',
      prNumbers: [7],
      runId: 1
    });

    expect(result.channel).toBe('C999');
    expect(result.passengers).toEqual([{ pr: 7, login: 'alice', email: 'alice@example.com', slackId: 'USLACK' }]);
    expect(slackCalls()).toContain('https://slack.com/api/conversations.create');
    expect(slackCalls()).toContain('https://slack.com/api/conversations.invite');
  });

  it('posts text to a channel', async () => {
    await postToChannel('xoxb', 'C1', 'hello');

    expect(slackCalls()).toContain('https://slack.com/api/chat.postMessage');
  });

  it('substitutes the analysis prompt', async () => {
    await requestAnalysis({
      token: 'xoxb',
      channel: 'C1',
      sha: 'abcdef12345',
      prompt: '<@UAGENT> analyze {repo} {short_sha}'
    });

    const firstCall = (globalThis.fetch as unknown as Mock<any>).mock.calls[0];
    const body = String((firstCall?.[1] as RequestInit | undefined)?.body ?? '');
    expect(body).toContain('UAGENT');
    expect(body).toContain('repo');
    expect(body).toContain('abcdef1');
  });

  it('archives a channel', async () => {
    await archiveChannel('xoxb', 'C1');

    expect(slackCalls()).toContain('https://slack.com/api/conversations.archive');
  });
});
