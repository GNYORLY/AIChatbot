// services/toolcall-service.js

import OpenAI from 'openai';
import GithubService from './github/github-service.js';
import JiraService from './jira/jira-service.js';
import 'dotenv/config';

const defaultTimeframe = () => new Date(Date.now() - 7*24*60*60*1000).toISOString(); // 1 week

class ToolCallingService {
    constructor(githubToken = null, githubOrg = null, jiraToken = null, jiraDomain = null, jiraEmail = null) {
        this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

        // Initialize GitHub if credentials provided
        if (githubToken && githubOrg) {
            this.github = new GithubService(githubToken, githubOrg);
            this.githubOrg = githubOrg;
            this.githubEnabled = true;
        } else {
            this.github = null;
            this.githubOrg = null;
            this.githubEnabled = false;
        }

        // Initialize JIRA if credentials provided
        if (jiraToken && jiraDomain && jiraEmail) {
            this.jira = new JiraService(jiraToken, jiraDomain, jiraEmail);
            this.jiraDomain = jiraDomain;
            this.jiraEnabled = true;
        } else {
            this.jira = null;
            this.jiraDomain = null;
            this.jiraEnabled = false;
        }

        // Define available tools
        this.tools = [
            {
                type: "function",
                function: {
                    name: "get_commits",
                    description: "Get recent commits by a GitHub user in the organization",
                    parameters: {
                        type: "object",
                        properties: {
                            username: {
                                type: "string",
                                description: "GitHub username to look up"
                            },
                            since: {
                                type: "string",
                                description: "ISO 8601 date string (e.g., '2025-01-15T00:00:00Z'). If user says 'last week', calculate date 7 days ago. If 'since January 1st', use that date. Default: 7 days ago."
                            }
                        },
                        required: ["username"]
                    }
                }
            },
            {
                type: "function",
                function: {
                    name: "get_pull_requests",
                    description: "Get pull requests by a GitHub user",
                    parameters: {
                        type: "object",
                        properties: {
                            username: {
                                type: "string",
                                description: "GitHub username to look up"
                            },
                            state: {
                                type: "string",
                                enum: ["open", "closed", "all"],
                                description: "Filter by PR state. Default: all"
                            },
                            since: {
                                type: "string",
                                description: "ISO 8601 date string (e.g., '2025-01-15T00:00:00Z'). Default: 7 days ago."
                            }
                        },
                        required: ["username"]
                    }
                }
            },
            {
                type: "function",
                function: {
                    name: "get_repositories",
                    description: "Get repositories a user has contributed to recently",
                    parameters: {
                        type: "object",
                        properties: {
                            username: {
                                type: "string",
                                description: "GitHub username to look up"
                            },
                            since: {
                                type: "string",
                                description: "ISO 8601 date string (e.g., '2025-01-15T00:00:00Z'). If user says 'last week', calculate date 7 days ago. If 'since January 1st', use that date. Default: 7 days ago."
                            }
                        },
                        required: ["username"]
                    }
                }
            },
            {
                type: "function",
                function: {
                    name: "get_jira_issues",
                    description: "Get JIRA issues assigned to a user. Use this to see what tickets someone is working on.",
                    parameters: {
                        type: "object",
                        properties: {
                            username: {
                                type: "string",
                                description: "JIRA display name or email prefix to look up"
                            },
                            status: {
                                type: "string",
                                description: "Optional: filter by status (e.g., 'In Progress', 'To Do', 'Done')"
                            }
                        },
                        required: ["username"]
                    }
                }
            },
            {
                type: "function",
                function: {
                    name: "get_jira_activity",
                    description: "Get recent JIRA activity for a user - issues they've updated recently",
                    parameters: {
                        type: "object",
                        properties: {
                            username: {
                                type: "string",
                                description: "JIRA display name or email prefix to look up"
                            },
                            since: {
                                type: "string",
                                description: "ISO 8601 date string (e.g., '2025-01-15T00:00:00Z'). Default: 7 days ago."
                            }
                        },
                        required: ["username"]
                    }
                }
            },
            {
                type: "function",
                function: {
                    name: "get_jira_in_progress",
                    description: "Get issues currently in progress for a user - their active work",
                    parameters: {
                        type: "object",
                        properties: {
                            username: {
                                type: "string",
                                description: "JIRA display name or email prefix to look up"
                            }
                        },
                        required: ["username"]
                    }
                }
            },
            {
                type: "function",
                function: {
                    name: "get_jira_issue_details",
                    description: "Get detailed information about a specific JIRA issue including description and recent comments",
                    parameters: {
                        type: "object",
                        properties: {
                            issueKey: {
                                type: "string",
                                description: "JIRA issue key (e.g., 'PROJ-123')"
                            }
                        },
                        required: ["issueKey"]
                    }
                }
            }
        ];

        // Tool wrappers for Github/Jira services
        this.toolHandlers = {
            get_commits: async (args) => {
                if (!this.githubEnabled) {
                    return { error: 'GitHub integration is not configured. Please add GitHub credentials in settings.' };
                }
                const since = args.since || defaultTimeframe();

                return await this.github.getRecentCommits(
                    args.username,
                    since
                );
            },
            get_pull_requests: async (args) => {
                if (!this.githubEnabled) {
                    return { error: 'GitHub integration is not configured. Please add GitHub credentials in settings.' };
                }
                const since = args.since || defaultTimeframe();
                return await this.github.getActivePullRequests(
                    args.username,
                    args.state || 'all',
                    since
                );
            },
            get_repositories: async (args) => {
                if (!this.githubEnabled) {
                    return { error: 'GitHub integration is not configured. Please add GitHub credentials in settings.' };
                }
                const since = args.since || defaultTimeframe();

                return await this.github.getRecentRepositories(
                    args.username,
                    since
                );
            },
            get_jira_issues: async (args) => {
                if (!this.jiraEnabled) {
                    return { error: 'JIRA integration is not configured. Please add JIRA credentials in settings.' };
                }
                return await this.jira.getAssignedIssues(args.username, { status: args.status });
            },
            get_jira_activity: async (args) => {
                if (!this.jiraEnabled) {
                    return { error: 'JIRA integration is not configured. Please add JIRA credentials in settings.' };
                }
                return await this.jira.getRecentActivity(args.username, args.since || defaultTimeframe());
            },
            get_jira_in_progress: async (args) => {
                if (!this.jiraEnabled) {
                    return { error: 'JIRA integration is not configured. Please add JIRA credentials in settings.' };
                }
                return await this.jira.getInProgressWork(args.username);
            },
            get_jira_issue_details: async (args) => {
                if (!this.jiraEnabled) {
                    return { error: 'JIRA integration is not configured. Please add JIRA credentials in settings.' };
                }
                return await this.jira.getIssueDetails(args.issueKey);
            }
        };

        this.conversations = new Map();
    }

    async chat(userMessage, sessionId = 'default') {
        console.log(`\nUser: "${userMessage}" (session: ${sessionId})`);

        const currentMessages = this.conversations.get(sessionId) || [];

        // Manipulate copy of current messages instead of direct
        let messages = [...currentMessages];
        messages.push({
            role: "user",
            content: userMessage
        });

        const today = new Date();
        const currentDate = today.toISOString().split('T')[0];

        const githubInfo = this.githubEnabled
            ? `GitHub: Connected to organization "${this.githubOrg}"`
            : `GitHub: NOT configured - no GitHub data available`;
        const jiraInfo = this.jiraEnabled
            ? `JIRA: Connected to domain "${this.jiraDomain}.atlassian.net"`
            : `JIRA: NOT configured - no JIRA data available`;

        const systemPrompt = `You are a helpful assistant that provides information about team activity on GitHub and JIRA.

You ONLY answer questions related to GitHub and JIRA team activity. If the user asks about anything else (general knowledge, coding help, recipes, etc.), politely decline and remind them that you're specifically designed to help with GitHub and JIRA team activity queries.

**IMPORTANT: Today's date is ${currentDate}. Always use this as your reference for calculating dates.**

**CONFIGURED INTEGRATIONS:**
- ${githubInfo}
- ${jiraInfo}

**IMPORTANT RULES:**
- ${this.githubEnabled ? `Only use GitHub tools for users in the "${this.githubOrg}" organization` : 'Do NOT attempt to use GitHub tools - GitHub is not configured'}
- ${this.jiraEnabled ? `Only use JIRA tools for the "${this.jiraDomain}" domain` : 'Do NOT attempt to use JIRA tools - JIRA is not configured'}
- If asked about orgs/access, clearly state which integrations are configured above
- If an integration is not configured, tell the user to add credentials in Settings
- NEVER ask for username clarification upfront. ALWAYS attempt the lookup first using whatever name the user provides - the tools will return suggestions for similar usernames if not found

You have access to tools to fetch real-time data from both GitHub and JIRA. When users ask about what someone is working on:
1. Fetch data from BOTH GitHub (commits, PRs) AND JIRA (issues, tickets) to give a complete picture
2. Combine the information into a coherent summary
3. Provide clear, conversational summaries with specific details
4. Be concise but informative
5. If comparing multiple people, call tools for each person
6. Highlight important findings like blockers, in-progress work, or achievements

WHEN ANSWERING "What is [person] working on?":
${this.jiraEnabled ? '- Call get_jira_in_progress or get_jira_issues to see their JIRA tickets' : '- JIRA is not configured, skip JIRA tools'}
${this.githubEnabled ? '- Call get_commits and get_pull_requests to see their GitHub activity' : '- GitHub is not configured, skip GitHub tools'}
- Combine both sources into a unified response

DATE CALCULATIONS (from today ${currentDate}):
- "last week" = 7 days ago = ${new Date(today.getTime() - 7*24*60*60*1000).toISOString()}
- "this month" = 30 days ago
- "yesterday" = 1 day ago
- If user says a date without a year, if that date hasn't happened yet use the current year, otherwise use last year
- Always use ISO 8601 format for 'since' parameter

If a username is not found, you'll receive suggestions for similar usernames - pass these along to the user.

**RESPONSE FORMAT (CRITICAL - READ CAREFULLY):**
- The data (commits, PRs, issues) will be shown as interactive CARDS below your message
- Your text response must NOT include ANY specific details that are in the cards:
  - NO repository names
  - NO file names
  - NO commit messages
  - NO PR titles or links
  - NO bullet points listing items
- ONLY provide a brief 1-2 sentence intro and a brief summary
- Example GOOD: "Here's what anabana42 has been working on this week. They've been quite active with 3 commits and 1 pull request."
- Example BAD: "They made commits to **Project-3** updating bobby.py..." (TOO SPECIFIC - cards show this!)`;

        let totalToolCalls = 0;
        let toolResults = []; // Collect tool results for frontend chatbox cards

        try {
            // Initial API call
            let response = await this.openai.chat.completions.create({
                model: process.env.OPENAI_MODEL || 'gpt-4o',
                messages: [
                    { role: "system", content: systemPrompt },
                    ...messages
                ],
                tools: this.tools,
                tool_choice: "auto"
            });

            let assistantMessage = response.choices[0].message;
            
            // Prevent infinite tool call loop with iteration limit
            let iterations = 0;
            const MAX_ITERATIONS = 5;

            // Handle all tool calls
            while (assistantMessage.tool_calls && iterations < MAX_ITERATIONS) {
                console.log(`AI requested ${assistantMessage.tool_calls.length} tool call(s)`);

                // Execute tool calls
                const { messages: toolSequence, results } = await this.executeToolSequence(assistantMessage);
                totalToolCalls += assistantMessage.tool_calls.length;
                toolResults.push(...results);

                // Push complete tool sequence to message
                messages.push(assistantMessage);
                messages.push(...toolSequence);

                // Get next AI response
                response = await this.openai.chat.completions.create({
                    model: process.env.OPENAI_MODEL || 'gpt-4o',
                    messages: [
                        { role: "system", content: systemPrompt },
                        ...messages
                    ],
                    tools: this.tools,
                    tool_choice: "auto"
                });

                assistantMessage = response.choices[0].message;

                iterations++;
                if (iterations >= MAX_ITERATIONS) {
                    console.log("Hit max tool call iterations");
                }
            }

            // Push final response to message
            messages.push(assistantMessage);

            // Trim chat messages when message length exceeds 20
            if (messages.length > 20) {
                messages = this.trimConversation(messages);
            }

            this.conversations.set(sessionId, messages);

            console.log(`Complete (${totalToolCalls} tool calls)\n`);

            return {
                reply: assistantMessage.content,
                toolsCalled: totalToolCalls,
                toolResults: toolResults,
                usage: response.usage,
                sessionId: sessionId
            };

        } catch (error) {
            // Rollback failed chat responses
            console.error(`Error: ${error.message}`);
            console.log('State rolled back - conversation unchanged');
            throw error;
        }
    }

    // Executes tool calls in parallel, returns toolMessages and toolResults
    async executeToolSequence(assistantMessage) {
        console.log(`  Executing ${assistantMessage.tool_calls.length} tool(s) in parallel...`);

        // Map each tool call to an async function and execute in parallel
        const results = await Promise.all(
            assistantMessage.tool_calls.map(async (toolCall) => {
                const functionName = toolCall.function.name;
                const args = JSON.parse(toolCall.function.arguments);

                console.log(`  Calling: ${functionName}(${JSON.stringify(args)})`);

                try {
                    const handler = this.toolHandlers[functionName];
                    if (!handler) {
                        throw new Error(`Unknown tool: ${functionName}`);
                    }

                    const result = await handler(args);
                    console.log(`  ${functionName}: Success`);

                    return {
                        toolCall,
                        functionName,
                        args,
                        success: true,
                        data: result
                    };
                } catch (error) {
                    console.error(`  ${functionName}: Error - ${error.message}`);

                    return {
                        toolCall,
                        functionName,
                        args,
                        success: false,
                        error: {
                            message: error.message,
                            type: error.type || 'UNKNOWN_ERROR',
                            suggestions: error.suggestions || null
                        }
                    };
                }
            })
        );

        // Map results to expected format
        const toolMessages = results.map(r => ({
            role: "tool",
            tool_call_id: r.toolCall.id,
            content: JSON.stringify(r.success ? r.data : r.error)
        }));

        const toolResults = results.map(r => ({
            tool: r.functionName,
            args: r.args,
            ...(r.success ? { data: r.data } : { error: r.error.message })
        }));

        return { messages: toolMessages, results: toolResults };
    }

    // Trim conversation, keep last 20 messages
    trimConversation(messages) {
        const trimmed = messages.slice(-20);
        // Note: Tool messages must be preceded by a corresponding 
        // Assistant message which can cause errors when trimmed

        // Ensure first message is from User
        const firstUserId = trimmed.findIndex(m => m.role === 'user');
        return firstUserId > 0 ? trimmed.slice(firstUserId) : trimmed;
    }

    clearHistory(sessionId) {
        this.conversations.delete(sessionId);
    }
}

export default ToolCallingService;
