// services/github/github-client.js

import { Octokit } from "@octokit/rest";

class GithubClient {
  constructor(token) {
    this.octokit = new Octokit({ auth: token });
  }

  // Get commits by user in organization
  async getCommitsByUser(username, org, since) {
    try {
      let query = `author:${username} org:${org}`;

      if (since) {
        query += ` committer-date:>=${since}`;
      }

      const response = await this.octokit.rest.search.commits({
        q: query,
        sort: 'committer-date',
        order: 'desc',
        per_page: 100
      });

      return response.data.items.map(commit => ({
        repo: commit.repository.full_name,
        message: commit.commit.message.split('\n')[0],
        sha: commit.sha,
        url: commit.html_url,
        date: commit.commit.committer.date
      }));
    } catch (error) {
      console.error('Error fetching commits:', error.message);
      return [];
    }
  }

  // Get pull requests by user in organization
  async getPullRequestsByUser(username, org, state = 'all', since = null) {
    try {
      let query = `type:pr author:${username} org:${org}`;

      if (state !== 'all') {
        query += ` is:${state}`;
      }

      if (since) {
        query += ` created:>=${since}`;
      }

      const response = await this.octokit.rest.search.issuesAndPullRequests({
        q: query,
        sort: 'created',
        order: 'desc',
        per_page: 100
      });

      return response.data.items.map(pr => ({
        repo: pr.repository_url.split('/').slice(-2).join('/'),
        title: pr.title,
        url: pr.html_url,
        state: pr.state,
        created_at: pr.created_at,
        number: pr.number
      }));
    } catch (error) {
      console.error('Error fetching PRs:', error.message);
      return [];
    }
  }

  // Get repositories user has contributed to in organization
  extractRepos(commits, pullRequests) {
    const repos = new Set();

    commits.forEach(c => repos.add(c.repo));
    pullRequests.forEach(pr => repos.add(pr.repo));

    return [...repos];
  }

  // Get all GitHub activity of user in organization
  async getGithubActivity(username, org, since) {
    if (!org) {
      throw new Error('GitHub organization is required');
    }

    const [commits, pullRequests] = await Promise.all([
      this.getCommitsByUser(username, org, since),
      this.getPullRequestsByUser(username, org, 'all', since)
    ]);

    const repos = this.extractRepos(commits, pullRequests);

    return {
      commits,
      pullRequests,
      repos,
    };
  }
}

export default GithubClient;
