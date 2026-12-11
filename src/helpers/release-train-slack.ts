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
import { HelperInputs } from '../types/generated';
import { ReleaseTrainPassenger } from '../utils/release-train';
import { announceTrain, archiveChannel, openChannel, postToChannel, requestAnalysis } from '../utils/release-train-slack';

export class ReleaseTrainSlack extends HelperInputs {
  operation = '';
  slack_token = '';
  declare channel?: string;
  declare channel_prefix?: string;
  declare sha?: string;
  declare previous_sha?: string;
  declare pr_numbers?: string;
  declare passengers?: string;
  declare slack_team_id?: string;
  declare sre_agent_slack_id?: string;
  declare analysis_prompt?: string;
  declare text?: string;
  declare spinnaker_url?: string;
}

export const releaseTrainSlack = async (inputs: ReleaseTrainSlack): Promise<string> => {
  switch (inputs.operation) {
    case 'open': {
      const result = await openChannel({
        token: inputs.slack_token,
        teamId: inputs.slack_team_id,
        sreAgentSlackId: inputs.sre_agent_slack_id,
        channelPrefix: inputs.channel_prefix,
        sha: inputs.sha ?? '',
        prNumbers: JSON.parse(inputs.pr_numbers || '[]') as number[],
        runId: context.runId
      });
      return JSON.stringify(result);
    }
    case 'announce':
      await announceTrain({
        token: inputs.slack_token,
        channel: inputs.channel ?? '',
        sha: inputs.sha ?? '',
        previousSha: inputs.previous_sha,
        passengers: JSON.parse(inputs.passengers || '[]') as ReleaseTrainPassenger[],
        spinnakerUrl: inputs.spinnaker_url
      });
      return '';
    case 'analysis':
      await requestAnalysis({
        token: inputs.slack_token,
        channel: inputs.channel ?? '',
        sha: inputs.sha ?? '',
        prompt: inputs.analysis_prompt,
        sreAgentSlackId: inputs.sre_agent_slack_id
      });
      return '';
    case 'archive':
      await archiveChannel(inputs.slack_token, inputs.channel ?? '');
      return '';
    case 'post':
      await postToChannel(inputs.slack_token, inputs.channel ?? '', inputs.text ?? '');
      return '';
    default:
      core.setFailed(`Unknown release-train-slack operation: ${inputs.operation}`);
      return '';
  }
};
