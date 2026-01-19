// server/index.js

import express from 'express'
import cors from 'cors'
import morgan from 'morgan'
import 'dotenv/config'
import path from 'path'
import { fileURLToPath } from 'url'
import { connectToDatabase } from '../database/connection.js'
import { getSettings, updateSettings, getMaskedSettings } from '../database/models/Settings.js'
import ToolCallingService from '../services/toolcall-service.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()

// Initialize tool calling service
let toolService = null

// Middleware
app.use(cors({ origin: '*' }))
app.use(express.json())
app.use(morgan('dev'))

// Serve static files from public directory
app.use(express.static(path.join(__dirname, '..', 'public')))

// Get settings endpoint with masked tokens
app.get('/settings', async (req, res) => {
  try {
    const settings = await getMaskedSettings()
    res.json(settings)
  } catch (error) {
    console.error('Error fetching settings:', error)
    res.status(500).json({ error: 'Failed to fetch settings' })
  }
})

// Save settings endpoint
app.post('/settings', async (req, res) => {
  try {
    const { githubToken, githubOrg, jiraToken, jiraOrg, jiraEmail } = req.body

    // Get current settings from db
    const currentSettings = await getSettings()

    // Update Github and Jira credentials
    // Only update tokens if new values are provided
    const updateData = {
      githubToken: githubToken && !githubToken.includes('****')
        ? githubToken
        : currentSettings.github?.token || '',
      githubOrg: githubOrg ?? currentSettings.github?.org ?? '',
      jiraToken: jiraToken && !jiraToken.includes('****')
        ? jiraToken
        : currentSettings.jira?.token || '',
      jiraOrg: jiraOrg ?? currentSettings.jira?.org ?? '',
      jiraEmail: jiraEmail ?? currentSettings.jira?.email ?? ''
    }

    await updateSettings(updateData)

    // Reinitialize the tool service with new settings
    await initializeToolService()

    res.json({
      success: true,
      message: 'Settings saved successfully',
      settings: await getMaskedSettings()
    })
  } catch (error) {
    console.error('Error saving settings:', error)
    res.status(500).json({ error: 'Failed to save settings' })
  }
})

// Main chat endpoint
app.post('/chat', async (req, res) => {
  const { message, sessionId = 'default' } = req.body

  if (!message) {
    return res.status(400).json({ error: 'Message is required' })
  }

  if (!toolService) {
    return res.status(503).json({
      error: 'Service not ready. Please configure your settings first.'
    })
  }

  try {
    // Pass input to tool calling service
    const result = await toolService.chat(message, sessionId)

    res.json({
      reply: result.reply,
      toolsCalled: result.toolsCalled,
      toolResults: result.toolResults,
      usage: result.usage
    })
  } catch (error) {
    console.error('Chat error:', error)
    res.status(500).json({
      error: 'Failed to process message',
      details: error.message
    })
  }
})

// Clear conversation history
app.delete('/chat/history/:sessionId', async (req, res) => {
  const { sessionId } = req.params
  if (toolService) {
    toolService.clearHistory(sessionId)
  }
  res.json({ success: true, message: `History cleared for ${sessionId}` })
})

// Health check
app.get('/health', async (req, res) => {
  res.json({ status: 'ok' })
})

// Initialize tool calling service with current settings
async function initializeToolService() {
  try {
    const settings = await getSettings()

    const hasGithub = settings.github?.token && settings.github?.org
    const hasJira = settings.jira?.token && settings.jira?.org && settings.jira?.email

    if (hasGithub || hasJira) {
      toolService = new ToolCallingService(
        hasGithub ? settings.github.token : null,
        hasGithub ? settings.github.org : null,
        hasJira ? settings.jira.token : null,
        hasJira ? settings.jira.org : null,
        hasJira ? settings.jira.email : null
      )

      const githubStatus = hasGithub ? 'GitHub enabled' : 'GitHub disabled'
      const jiraStatus = hasJira ? 'JIRA enabled' : 'JIRA disabled'
      console.log(`Tool service initialized: ${githubStatus}, ${jiraStatus}`)
    } else {
      console.log('Waiting for credentials to be configured...')
      toolService = null
    }
  } catch (error) {
    console.error('Error initializing tool service:', error)
    toolService = null
  }
}

// Start server
async function start() {
  try {
    // Connect to MongoDB
    await connectToDatabase()

    // Initialize tool service with saved settings
    await initializeToolService()

    const PORT = process.env.PORT || 3000
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running at http://localhost:${PORT}`)
    })
  } catch (err) {
    console.error(err)
    process.exit(1)
  }
}

start()
