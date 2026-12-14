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

import { context } from '@actions/github';
import { octokit } from '../octokit';

export const DEFAULT_TRAIN_STATUS_MARKER = '<!-- release-train-status -->';

type Comment = { id: number; user?: { type?: string } | null; body?: string | null };

const listAllComments = async (issue_number: number) => {
  const comments: Comment[] = [];
  for (let page = 1; ; page++) {
    const { data } = await octokit.issues.listComments({ issue_number, per_page: 100, page, ...context.repo });
    comments.push(...(data as Comment[]));
    if (data.length < 100) return comments;
  }
};

export const findTrainStatus = async (issue_number: number, marker: string) => {
  const comments = await listAllComments(issue_number);
  return comments.find(comment => comment.user?.type === 'Bot' && comment.body?.includes(marker));
};

export const upsertTrainStatus = async ({
  issue_number,
  body,
  marker = DEFAULT_TRAIN_STATUS_MARKER
}: {
  issue_number: number;
  body: string;
  marker?: string;
}) => {
  const existing = await findTrainStatus(issue_number, marker);
  const fullBody = `${marker}\n${body}`;
  if (existing?.body === fullBody) return;
  if (existing) return octokit.issues.updateComment({ comment_id: existing.id, body: fullBody, ...context.repo });
  return octokit.issues.createComment({ issue_number, body: fullBody, ...context.repo });
};

export const updateTrainStatusIfPresent = async ({
  issue_number,
  body,
  marker = DEFAULT_TRAIN_STATUS_MARKER
}: {
  issue_number: number;
  body: string;
  marker?: string;
}) => {
  const existing = await findTrainStatus(issue_number, marker);
  if (!existing) return;
  const fullBody = `${marker}\n${body}`;
  if (existing.body === fullBody) return;
  return octokit.issues.updateComment({ comment_id: existing.id, body: fullBody, ...context.repo });
};
