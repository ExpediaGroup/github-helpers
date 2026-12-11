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

import { HelperInputs } from '../types/generated';
import { context } from '@actions/github';
import { octokit } from '../octokit';

const DEFAULT_MARKER = '<!-- release-train-status -->';

export class ReleaseTrainComment extends HelperInputs {
  pull_number = '';
  body = '';
  declare mode?: string;
  declare marker?: string;
}

type Comment = { id: number; user?: { type?: string } | null; body?: string | null };

const listAllComments = async (issue_number: number) => {
  const comments: Comment[] = [];
  for (let page = 1; ; page++) {
    const { data } = await octokit.issues.listComments({ issue_number, per_page: 100, page, ...context.repo });
    comments.push(...(data as Comment[]));
    if (data.length < 100) return comments;
  }
};

export const releaseTrainComment = async ({ pull_number, body, mode = 'upsert', marker = DEFAULT_MARKER }: ReleaseTrainComment) => {
  const issue_number = Number(pull_number);
  const comments = await listAllComments(issue_number);
  const existing = comments.find(comment => comment.user?.type === 'Bot' && comment.body?.includes(marker));
  const fullBody = `${marker}\n${body}`;

  if (existing?.body === fullBody) return;

  if (existing) {
    return octokit.issues.updateComment({ comment_id: existing.id, body: fullBody, ...context.repo });
  }

  if (mode === 'update') return;

  return octokit.issues.createComment({ issue_number, body: fullBody, ...context.repo });
};
