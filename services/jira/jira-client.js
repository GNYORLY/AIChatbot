// services/jira/jira-client.js

class JiraClient {
  constructor(token, domain, email) {
    this.domain = domain
    this.email = email
    this.token = token
    this.baseUrl = `https://${domain}.atlassian.net/rest/api/3`
  }

  // Create HTTP auth header for Jira API
  getAuthHeader() {
    const credentials = Buffer.from(`${this.email}:${this.token}`).toString('base64')
    return `Basic ${credentials}`
  }

  // Format HTTP request and call Jira API
  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`
    const response = await fetch(url, {
      ...options,
      headers: {
        'Authorization': this.getAuthHeader(),
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        ...options.headers
      }
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`JIRA API error (${response.status}): ${error}`)
    }

    return response.json()
  }

  // Perform Jira Query Language (JQL) search query
  async searchJql(jql, options = {}) {
    const { maxResults = 50, fields = [] } = options
    const body = { jql, maxResults, fields }
    return this.request('/search/jql', {
      method: 'POST',
      body: JSON.stringify(body)
    })
  }

  // Get all assigned Jira issues for user in domain
  async getAssignedIssues(username, options = {}) {
    const { maxResults = 50, status = null } = options

    let jql = `assignee = "${username}" ORDER BY updated DESC`
    if (status) {
      jql = `assignee = "${username}" AND status = "${status}" ORDER BY updated DESC`
    }

    const fields = ['summary', 'status', 'priority', 'updated', 'created', 'issuetype', 'project', 'description']
    const data = await this.searchJql(jql, { maxResults, fields })

    return data.issues.map(issue => ({
      key: issue.key,
      summary: issue.fields.summary,
      status: issue.fields.status?.name || 'Unknown',
      priority: issue.fields.priority?.name || 'None',
      type: issue.fields.issuetype?.name || 'Unknown',
      project: issue.fields.project?.name || 'Unknown',
      projectKey: issue.fields.project?.key || '',
      updated: issue.fields.updated,
      created: issue.fields.created,
      url: `https://${this.domain}.atlassian.net/browse/${issue.key}`
    }))
  }

  // Convert ISO date string to JQL date format
  toJqlDate(since) {
    if (!since) return null;
    const date = new Date(since);
    if (isNaN(date.getTime())) return null;
    return `"${date.toISOString().split('T')[0]}"`;
  }

  // Get updated issues for user in domain
  async getRecentlyUpdatedIssues(username, since) {
    const jqlDate = this.toJqlDate(since);
    const dateFilter = jqlDate ? ` AND updated >= ${jqlDate}` : '';
    const jql = `assignee = "${username}"${dateFilter} ORDER BY updated DESC`
    const fields = ['summary', 'status', 'priority', 'updated', 'created', 'issuetype', 'project']
    const data = await this.searchJql(jql, { maxResults: 50, fields })

    return data.issues.map(issue => ({
      key: issue.key,
      summary: issue.fields.summary,
      status: issue.fields.status?.name || 'Unknown',
      priority: issue.fields.priority?.name || 'None',
      type: issue.fields.issuetype?.name || 'Unknown',
      project: issue.fields.project?.name || 'Unknown',
      projectKey: issue.fields.project?.key || '',
      updated: issue.fields.updated,
      created: issue.fields.created,
      url: `https://${this.domain}.atlassian.net/browse/${issue.key}`
    }))
  }

  // Get details for Jira issue
  async getIssueDetails(issueKey) {
    const data = await this.request(`/issue/${issueKey}?fields=summary,status,priority,updated,created,issuetype,project,description,assignee,reporter,comment`)

    const comments = data.fields.comment?.comments || []
    const recentComments = comments.slice(-5).map(c => ({
      author: c.author?.displayName || 'Unknown',
      body: c.body?.content?.[0]?.content?.[0]?.text || '[Complex content]',
      created: c.created
    }))

    return {
      key: data.key,
      summary: data.fields.summary,
      status: data.fields.status?.name || 'Unknown',
      priority: data.fields.priority?.name || 'None',
      type: data.fields.issuetype?.name || 'Unknown',
      project: data.fields.project?.name || 'Unknown',
      description: this.extractTextFromADF(data.fields.description),
      assignee: data.fields.assignee?.displayName || 'Unassigned',
      reporter: data.fields.reporter?.displayName || 'Unknown',
      updated: data.fields.updated,
      created: data.fields.created,
      recentComments,
      url: `https://${this.domain}.atlassian.net/browse/${data.key}`
    }
  }

  // Extract text from Atlassian Document Format (ADF) object 
  extractTextFromADF(adf) {
    if (!adf || !adf.content) return ''

    const extractText = (node) => {
      if (node.type === 'text') return node.text || ''
      if (node.content) return node.content.map(extractText).join('')
      return ''
    }

    return adf.content.map(extractText).join('\n').trim().slice(0, 500)
  }

  // Get active Jira issues for user in domain
  async getInProgressIssues(username) {
    const jql = `assignee = "${username}" AND status IN ("In Progress", "In Review", "In Development") ORDER BY updated DESC`
    const fields = ['summary', 'status', 'priority', 'updated', 'issuetype', 'project']
    const data = await this.searchJql(jql, { maxResults: 50, fields })

    return data.issues.map(issue => ({
      key: issue.key,
      summary: issue.fields.summary,
      status: issue.fields.status?.name || 'Unknown',
      priority: issue.fields.priority?.name || 'None',
      type: issue.fields.issuetype?.name || 'Unknown',
      project: issue.fields.project?.name || 'Unknown',
      updated: issue.fields.updated,
      url: `https://${this.domain}.atlassian.net/browse/${issue.key}`
    }))
  }

  // Search for users in domain using Jira API's fuzzy matching
  async searchUsers(query) {
    const params = new URLSearchParams({ query })
    const users = await this.request(`/user/search?${params}`)

    return users.map(user => ({
      accountId: user.accountId,
      displayName: user.displayName,
      emailAddress: user.emailAddress,
      active: user.active
    }))
  }
}

export default JiraClient
