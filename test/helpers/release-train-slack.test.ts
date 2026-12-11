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

const { releaseTrainSlack } = await import('../../src/helpers/release-train-slack');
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

describe('release-train-slack', () => {
  beforeEach(() => {
    mock.clearAllMocks();
    globalThis.fetch = mockFetch();
    (octokit.pulls.get as unknown as Mock<any>).mockImplementation(async () => ({ data: { user: { type: 'User', login: 'alice' } } }));
    (octokit.users.getByUsername as unknown as Mock<any>).mockImplementation(async () => ({ data: { email: 'alice@example.com' } }));
  });

  it('opens a channel and invites the passengers and the agent', async () => {
    const result = JSON.parse(
      await releaseTrainSlack({
        operation: 'open',
        slack_token: 'xoxb',
        slack_team_id: 'T1',
        sre_agent_slack_id: 'UAGENT',
        sha: 'abcdef12345',
        pr_numbers: '[7]'
      })
    ) as any;

    expect(result.channel).toBe('C999');
    expect(result.passengers).toEqual([{ pr: 7, login: 'alice', email: 'alice@example.com', slackId: 'USLACK' }]);

    const calls = (globalThis.fetch as unknown as Mock<any>).mock.calls.map(call => String(call[0]));
    expect(calls).toContain('https://slack.com/api/conversations.create');
    expect(calls).toContain('https://slack.com/api/conversations.invite');
  });

  it('posts text to a channel', async () => {
    await releaseTrainSlack({ operation: 'post', slack_token: 'xoxb', channel: 'C1', text: 'hello' });

    const calls = (globalThis.fetch as unknown as Mock<any>).mock.calls.map(call => String(call[0]));
    expect(calls).toContain('https://slack.com/api/chat.postMessage');
  });

  it('substitutes the analysis prompt', async () => {
    await releaseTrainSlack({
      operation: 'analysis',
      slack_token: 'xoxb',
      channel: 'C1',
      sha: 'abcdef12345',
      sre_agent_slack_id: 'UAGENT',
      analysis_prompt: '<@{sre_agent_slack_id}> analyze {repo} {short_sha}'
    });

    const firstCall = (globalThis.fetch as unknown as Mock<any>).mock.calls[0];
    const body = String((firstCall?.[1] as RequestInit | undefined)?.body ?? '');
    expect(body).toContain('UAGENT');
    expect(body).toContain('repo');
    expect(body).toContain('abcdef1');
  });

  it('archives a channel', async () => {
    await releaseTrainSlack({ operation: 'archive', slack_token: 'xoxb', channel: 'C1' });

    const calls = (globalThis.fetch as unknown as Mock<any>).mock.calls.map(call => String(call[0]));
    expect(calls).toContain('https://slack.com/api/conversations.archive');
  });
});
