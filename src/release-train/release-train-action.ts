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

import * as core from '@actions/core';
import { context } from '@actions/github';
import { octokit } from '../octokit';
import { departTrain } from './release-train-depart';
import { prepareTrain } from './release-train-prepare';
import { archiveChannel, openChannel, parseSlackUserIds, postToChannel, requestAnalysis } from './release-train-slack';

const run = async () => {
  try {
    const operation = core.getInput('operation', { required: true });
    const slackToken = core.getInput('slack_token');

    switch (operation) {
      case 'prepare': {
        const result = await prepareTrain({
          version: core.getInput('version'),
          prNumbers: core.getInput('pr_numbers') ? (JSON.parse(core.getInput('pr_numbers')) as number[]) : undefined,
          branch: core.getInput('branch'),
          environment: core.getInput('environment') || 'production',
          maxTrainDurationHours: Number(core.getInput('max_train_duration_hours') || 3),
          slackToken,
          slackTeamId: core.getInput('slack_team_id'),
          channelPrefix: core.getInput('channel_prefix'),
          additionalSlackUserIds: parseSlackUserIds(core.getInput('additional_slack_user_ids')),
          targetUrl: core.getInput('target_url')
        });
        core.setOutput('output', result);
        return;
      }
      case 'open': {
        const result = await openChannel({
          token: slackToken,
          teamId: core.getInput('slack_team_id'),
          additionalSlackUserIds: parseSlackUserIds(core.getInput('additional_slack_user_ids')),
          channelPrefix: core.getInput('channel_prefix'),
          sha: core.getInput('sha'),
          prNumbers: JSON.parse(core.getInput('pr_numbers') || '[]') as number[],
          runId: context.runId
        });
        core.setOutput('output', JSON.stringify(result));
        return;
      }
      case 'post':
        await postToChannel(slackToken, core.getInput('channel'), core.getInput('text'));
        return;
      case 'analysis':
        await requestAnalysis({
          token: slackToken,
          channel: core.getInput('channel'),
          sha: core.getInput('sha'),
          prompt: core.getInput('analysis_prompt')
        });
        return;
      case 'archive':
        await archiveChannel(slackToken, core.getInput('channel'));
        return;
      case 'depart':
        await departTrain({
          trainState: core.getInput('train_state'),
          slackToken,
          announcement: core.getInput('announcement')
        });
        return;
      case 'dispatch':
        await octokit.repos.createDispatchEvent({
          event_type: core.getInput('event_type') || 'release_train',
          ...context.repo
        });
        return;
      default:
        core.setFailed(`Unknown release-train operation: ${operation}`);
    }
  } catch (error) {
    core.setFailed(error as Error);
  }
};

run();
