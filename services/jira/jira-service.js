// services/jira/jira-service.js

import JiraClient from './jira-client.js'

class JiraService {
  constructor(token, domain, email) {
    this.client = new JiraClient(token, domain, email)
    this.domain = domain
    this.userCache = new Map()
    this.cacheExpiry = 1 * 60 * 60 * 1000 // 1 hours
  }

  async validateAndResolveUser(username) {
    // Check username cache first
    const cacheKey = username.toLowerCase()
    const cached = this.userCache.get(cacheKey)
    if (cached && Date.now() - cached.timestamp < this.cacheExpiry) {
      return cached.data
    }

    // Search for user in JIRA
    // Jira employs its own username matching process via API
    try {
      const users = await this.client.searchUsers(username)

      console.log(`JIRA user search for "${username}": found ${users.length} users`)
      if (users.length > 0) {
        console.log(`  Users: ${users.map(u => u.displayName).join(', ')}`)
      }

      if (users.length === 0) {
        return {
          found: false,
          suggestions: [],
          error: `No JIRA user found matching "${username}"`
        }
      }

      // Find exact username match
      const exactMatch = users.find(u =>
        u.displayName.toLowerCase() === username.toLowerCase() ||
        u.emailAddress?.toLowerCase().split('@')[0] === username.toLowerCase()
      )

      if (exactMatch) {
        const result = { found: true, user: exactMatch }
        this.userCache.set(cacheKey, { data: result, timestamp: Date.now() })
        return result
      }

      // Return first match with suggestions
      const result = {
        found: true,
        user: users[0],
        suggestions: users.slice(0, 5).map(u => u.displayName)
      }
      this.userCache.set(cacheKey, { data: result, timestamp: Date.now() })
      return result
    } catch (error) {
      return {
        found: false,
        error: `Failed to search JIRA users: ${error.message}`
      }
    }
  }

  async getAssignedIssues(username, options = {}) {
    const userResult = await this.validateAndResolveUser(username)

    if (!userResult.found) {
      return {
        success: false,
        error: userResult.error,
        suggestions: userResult.suggestions || []
      }
    }

    try {
      // Use displayName for JIRA queries
      const issues = await this.client.getAssignedIssues(userResult.user.displayName, options)

      return {
        success: true,
        user: userResult.user.displayName,
        issues,
        count: issues.length
      }
    } catch (error) {
      return {
        success: false,
        error: `Failed to fetch issues: ${error.message}`
      }
    }
  }

  async getRecentActivity(username, since) {
    const userResult = await this.validateAndResolveUser(username)

    if (!userResult.found) {
      return {
        success: false,
        error: userResult.error,
        suggestions: userResult.suggestions || []
      }
    }

    try {
      const issues = await this.client.getRecentlyUpdatedIssues(userResult.user.displayName, since)

      return {
        success: true,
        user: userResult.user.displayName,
        issues,
        count: issues.length,
        since
      }
    } catch (error) {
      return {
        success: false,
        error: `Failed to fetch recent activity: ${error.message}`
      }
    }
  }

  async getInProgressWork(username) {
    const userResult = await this.validateAndResolveUser(username)

    if (!userResult.found) {
      return {
        success: false,
        error: userResult.error,
        suggestions: userResult.suggestions || []
      }
    }

    try {
      const issues = await this.client.getInProgressIssues(userResult.user.displayName)

      return {
        success: true,
        user: userResult.user.displayName,
        issues,
        count: issues.length
      }
    } catch (error) {
      return {
        success: false,
        error: `Failed to fetch in-progress work: ${error.message}`
      }
    }
  }

  async getIssueDetails(issueKey) {
    try {
      const issue = await this.client.getIssueDetails(issueKey)
      return {
        success: true,
        issue
      }
    } catch (error) {
      return {
        success: false,
        error: `Failed to fetch issue ${issueKey}: ${error.message}`
      }
    }
  }
}

export default JiraService
