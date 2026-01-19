// services/github/github-service.js

import GithubClient from './github-client.js';
import { distance } from 'fastest-levenshtein';

class GithubService {
    constructor(githubToken, orgName) {
        this.token = githubToken;
        this.org = orgName;
        this.client = new GithubClient(githubToken);
        this.memberCache = null;
        this.memberCacheExpiry = null;
        this.memberCacheTTL = 60 * 60 * 1000; // 1 hour
    }

    // Wrapper methods that validate then fetch data
    async getRecentCommits(username, since) {
        const validatedUsername = await this.validateOrgMember(username);
        const activity = await this.client.getGithubActivity(validatedUsername, this.org, since);
        return activity.commits;
    }

    async getActivePullRequests(username, state = 'all', since = null) {
        const validatedUsername = await this.validateOrgMember(username);
        const activity = await this.client.getGithubActivity(validatedUsername, this.org, since);
        return activity.pullRequests;
    }

    async getRecentRepositories(username, since) {
        const validatedUsername = await this.validateOrgMember(username);
        const activity = await this.client.getGithubActivity(validatedUsername, this.org, since);
        return activity.repos;
    }

    // User validation function
    async validateOrgMember(username) {
        const members = await this.getOrgMembers();

        const exactMatch = members.find(
            m => m.toLowerCase() === username.toLowerCase()
        );

        if (exactMatch) {
            return exactMatch;
        }

        // If exact name not found, find similar usernames
        const similar = this.findSimilarUsernames(username, members);

        if (similar.length > 0) {
            // Throw special error with suggestions
            const error = new Error(
                `User '${username}' not found. Did you mean: ${similar.slice(0, 5).join(', ')}?`
            );
            error.type = 'USERNAME_NOT_FOUND';
            error.suggestions = similar;
            error.originalQuery = username;
            throw error;
        }

        // No similar matches
        throw new Error(
            `User '${username}' is not a member of organization '${this.org}'`
        );
    }

    // Get all org members (cached for 1 hour)
    async getOrgMembers() {
        const now = Date.now();

        // Check if cache is valid
        if (this.memberCache && this.memberCacheExpiry > now) {
            return this.memberCache;
        }

        // Fetch from GitHub
        try {
            const members = [];
            let page = 1;
            let hasMore = true;

            while (hasMore) {
                const response = await fetch(
                    `https://api.github.com/orgs/${this.org}/members?per_page=100&page=${page}`,
                    {
                        headers: {
                            'Authorization': `token ${this.token}`,
                            'Accept': 'application/vnd.github.v3+json'
                        }
                    }
                );

                if (!response.ok) {
                    throw new Error(`GitHub API error: ${response.status}`);
                }

                const data = await response.json();
                members.push(...data.map(member => member.login));

                hasMore = data.length === 100;
                page++;
            }

            // Cache results
            this.memberCache = members;
            this.memberCacheExpiry = now + this.memberCacheTTL;

            console.log(`Loaded ${members.length} org members`);

            return members;

        } catch (error) {
            console.error('Error fetching org members:', error.message);
            throw error;
        }
    }

    // Find similar usernames using multiple strategies
    findSimilarUsernames(query, members, maxSuggestions = 5) {
        const lowerQuery = query.toLowerCase();
        const suggestions = [];

        for (const member of members) {
            const lowerMember = member.toLowerCase();
            let score = 0;

            // 1: Exact match
            if (lowerMember === lowerQuery) {
                score = 1000;
            }
            // 2: Starts with
            else if (lowerMember.startsWith(lowerQuery)) {
                score = 100;
            }
            // 3: Contains
            else if (lowerMember.includes(lowerQuery)) {
                score = 50;
            }
            // 4: Levenshtein distance
            else {
                const dist = distance(lowerQuery, lowerMember);
                if (dist <= 2) { // Max 2 edits
                    score = 30 - dist * 10; // Closer = higher score
                }
            }

            if (score > 0) {
                suggestions.push({ username: member, score });
            }
        }

        suggestions.sort((a, b) => b.score - a.score);

        // Return top usernames
        return suggestions.slice(0, maxSuggestions).map(s => s.username);
    }

    // Clear member cache
    clearMemberCache() {
        this.memberCache = null;
        this.memberCacheExpiry = null;
    }
}

export default GithubService;
