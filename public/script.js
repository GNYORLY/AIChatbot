const chatMessages = document.getElementById('chatMessages');
const messageInput = document.getElementById('messageInput');
const sendButton = document.getElementById('sendButton');

// Settings modal elements
const settingsButton = document.getElementById('settingsButton');
const settingsModal = document.getElementById('settingsModal');
const closeModal = document.getElementById('closeModal');
const cancelSettings = document.getElementById('cancelSettings');
const saveSettings = document.getElementById('saveSettings');
const settingsStatus = document.getElementById('settingsStatus');

// Settings input fields
const githubTokenInput = document.getElementById('githubToken');
const githubOrgInput = document.getElementById('githubOrg');
const jiraEmailInput = document.getElementById('jiraEmail');
const jiraTokenInput = document.getElementById('jiraToken');
const jiraOrgInput = document.getElementById('jiraOrg');

// Get or create new sessionId for user
function getOrCreateSessionId() {
    let sessionId = localStorage.getItem('chatSessionId');
    if (!sessionId) {
        sessionId = crypto.randomUUID();
        localStorage.setItem('chatSessionId', sessionId);
    }
    return sessionId;
}

const sessionId = getOrCreateSessionId();

function parseResponseText(content) {
    return content.trim();
}

function addMessage(content, isUser = false, toolResults = null) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isUser ? 'user' : 'bot'}`;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = isUser ? 'U' : 'B';

    const messageContent = document.createElement('div');
    messageContent.className = 'message-content';

    if (!isUser && toolResults && toolResults.length > 0) {
        const intro = parseResponseText(content);

        // Render cards from toolResults
        const cards = renderToolResultCards(toolResults);

        // Only use card layout if we actually have cards to show
        if (cards) {
            messageDiv.classList.add('has-cards');
            messageContent.classList.add('has-cards');

            // Show intro text
            if (intro) {
                const introDiv = document.createElement('div');
                introDiv.className = 'response-intro';
                introDiv.textContent = intro;
                messageContent.appendChild(introDiv);
            }

            messageContent.appendChild(cards);
        } else {
            // No cards, just show the content as text
            messageContent.textContent = content;
        }
    } else {
        messageContent.textContent = content;
    }

    messageDiv.appendChild(avatar);
    messageDiv.appendChild(messageContent);

    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function renderToolResultCards(toolResults) {
    const container = document.createElement('div');
    container.className = 'cards-container';

    for (const result of toolResults) {
        if (result.error) continue;
        const data = result.data;
        if (!data) continue;

        const username = result.args?.username || null;

        switch (result.tool) {
            case 'get_commits':
                // Data is returned as array directly
                if (Array.isArray(data) && data.length > 0) {
                    const section = createCardSection('Commits', 'github', username);
                    data.forEach(c => section.appendChild(createCommitCard(c)));
                    container.appendChild(section);
                }
                break;
            case 'get_pull_requests':
                // Data is returned as array directly
                if (Array.isArray(data) && data.length > 0) {
                    const section = createCardSection('Pull Requests', 'github', username);
                    data.forEach(pr => section.appendChild(createPRCard(pr)));
                    container.appendChild(section);
                }
                break;
            case 'get_jira_issues':
            case 'get_jira_activity':
            case 'get_jira_in_progress':
                // JIRA returns { issues: [...] }
                const issues = data.issues || (Array.isArray(data) ? data : []);
                if (issues.length > 0) {
                    const section = createCardSection('JIRA Issues', 'jira', username);
                    issues.forEach(i => section.appendChild(createJiraCard(i)));
                    container.appendChild(section);
                }
                break;
        }
    }
    return container.children.length > 0 ? container : null;
}

function createCardSection(title, type, username = null) {
    const section = document.createElement('div');
    section.className = 'card-section';

    const header = document.createElement('div');
    header.className = 'card-section-header';
    const icon = type === 'github' ? '🐙' : '📋';
    const userLabel = username ? ` (${username})` : '';
    header.textContent = `${icon} ${title}${userLabel}`;
    section.appendChild(header);

    return section;
}

function createCommitCard(commit) {
    const card = document.createElement('div');
    card.className = 'result-card commit-card';

    const topRow = document.createElement('div');
    topRow.className = 'card-top-row';

    const sha = document.createElement('a');
    sha.className = 'card-id';
    sha.href = commit.url || '#';
    sha.target = '_blank';
    sha.textContent = commit.sha ? commit.sha.substring(0, 7) : 'unknown';

    const repo = document.createElement('span');
    repo.className = 'card-badge repo-badge';
    repo.textContent = commit.repo || '';

    topRow.appendChild(sha);
    topRow.appendChild(repo);

    const message = document.createElement('div');
    message.className = 'card-title';
    message.textContent = commit.message || '';

    const date = document.createElement('div');
    date.className = 'card-date';
    date.textContent = formatDate(commit.date);

    card.appendChild(topRow);
    card.appendChild(message);
    card.appendChild(date);

    return card;
}

function createPRCard(pr) {
    const card = document.createElement('div');
    card.className = 'result-card pr-card';

    const topRow = document.createElement('div');
    topRow.className = 'card-top-row';

    const number = document.createElement('a');
    number.className = 'card-id';
    number.href = pr.url || '#';
    number.target = '_blank';
    number.textContent = `#${pr.number || '?'}`;

    const state = document.createElement('span');
    state.className = `card-status status-${(pr.state || 'open').toLowerCase()}`;
    state.textContent = (pr.state || 'OPEN').toUpperCase();

    topRow.appendChild(number);
    topRow.appendChild(state);

    const title = document.createElement('div');
    title.className = 'card-title';
    title.textContent = pr.title || '';

    const meta = document.createElement('div');
    meta.className = 'card-meta';
    meta.textContent = `${pr.repo || ''} • ${formatDate(pr.created_at || pr.date)}`;

    card.appendChild(topRow);
    card.appendChild(title);
    card.appendChild(meta);

    return card;
}

function createJiraCard(issue) {
    const card = document.createElement('div');
    card.className = 'result-card jira-card';

    const topRow = document.createElement('div');
    topRow.className = 'card-top-row';

    const key = document.createElement('a');
    key.className = 'card-id';
    key.href = issue.url || '#';
    key.target = '_blank';
    key.textContent = issue.key || '';

    const status = document.createElement('span');
    const statusLower = (issue.status || '').toLowerCase();
    let statusClass = 'status-open';
    if (statusLower.includes('progress') || statusLower.includes('review')) {
        statusClass = 'status-progress';
    } else if (statusLower.includes('done') || statusLower.includes('closed') || statusLower.includes('resolved')) {
        statusClass = 'status-done';
    }
    status.className = `card-status ${statusClass}`;
    status.textContent = issue.status || '';

    topRow.appendChild(key);
    topRow.appendChild(status);

    const summary = document.createElement('div');
    summary.className = 'card-title';
    summary.textContent = issue.summary || '';

    const details = document.createElement('div');
    details.className = 'card-details';
    const priorityIcon = getPriorityIcon(issue.priority);
    details.textContent = `${priorityIcon} ${issue.priority || ''} • ${issue.type || ''} • ${issue.project || ''}`;

    const date = document.createElement('div');
    date.className = 'card-date';
    date.textContent = `Updated: ${formatDate(issue.updated || issue.date)}`;

    card.appendChild(topRow);
    card.appendChild(summary);
    card.appendChild(details);
    card.appendChild(date);

    return card;
}

function getPriorityIcon(priority) {
    const p = (priority || '').toLowerCase();
    if (p.includes('highest') || p.includes('critical')) return '🔴';
    if (p.includes('high')) return '🟠';
    if (p.includes('medium')) return '🟡';
    if (p.includes('low')) return '🟢';
    if (p.includes('lowest')) return '⚪';
    return '⚪';
}

function formatDate(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function showTypingIndicator() {
    const indicator = document.createElement('div');
    indicator.className = 'message bot';
    indicator.id = 'typingIndicator';

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = 'B';

    const typingContent = document.createElement('div');
    typingContent.className = 'typing-indicator active';
    typingContent.innerHTML = '<span></span><span></span><span></span>';

    indicator.appendChild(avatar);
    indicator.appendChild(typingContent);
    chatMessages.appendChild(indicator);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function removeTypingIndicator() {
    const indicator = document.getElementById('typingIndicator');
    if (indicator) {
        indicator.remove();
    }
}

async function sendMessage() {
    const message = messageInput.value.trim();
    if (message === '') return;

    addMessage(message, true);
    messageInput.value = '';

    showTypingIndicator();

    // pass in sessionId
    try {
        const response = await fetch('/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message, sessionId })
        });

        const data = await response.json();
        removeTypingIndicator();

        if (response.status === 503) {
            addMessage("Please configure your GitHub or Jira credentials in Settings first.", false);
        } else if (data.error) {
            addMessage(`Error: ${data.error}`, false);
        } else {
            addMessage(data.reply, false, data.toolResults);
        }

    } catch (err) {
        removeTypingIndicator();
        addMessage("Error contacting server. Please check your connection.", false);
        console.error(err);
    }
}

// Settings Modal Functions
function openSettingsModal() {
    settingsModal.classList.add('active');
    loadSettings();
}

function closeSettingsModal() {
    settingsModal.classList.remove('active');
    hideStatus();
}

function showStatus(message, isSuccess) {
    settingsStatus.textContent = message;
    settingsStatus.className = `settings-status ${isSuccess ? 'success' : 'error'}`;
}

function hideStatus() {
    settingsStatus.className = 'settings-status';
    settingsStatus.textContent = '';
}

async function loadSettings() {
    try {
        const response = await fetch('/settings');
        const data = await response.json();

        if (data.github) {
            githubTokenInput.value = data.github.token || '';
            githubOrgInput.value = data.github.org || '';
        }

        if (data.jira) {
            jiraEmailInput.value = data.jira.email || '';
            jiraTokenInput.value = data.jira.token || '';
            jiraOrgInput.value = data.jira.org || '';
        }
    } catch (err) {
        console.error('Failed to load settings:', err);
    }
}

async function saveSettingsToServer() {
    saveSettings.disabled = true;
    saveSettings.textContent = 'Saving...';
    hideStatus();

    try {
        const response = await fetch('/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                githubToken: githubTokenInput.value,
                githubOrg: githubOrgInput.value,
                jiraEmail: jiraEmailInput.value,
                jiraToken: jiraTokenInput.value,
                jiraOrg: jiraOrgInput.value
            })
        });

        const data = await response.json();

        if (data.success) {
            showStatus('Settings saved successfully!', true);

            // Update displayed tokens with masked values
            if (data.settings?.github) {
                githubTokenInput.value = data.settings.github.token || '';
                githubOrgInput.value = data.settings.github.org || '';
            }
            if (data.settings?.jira) {
                jiraEmailInput.value = data.settings.jira.email || '';
                jiraTokenInput.value = data.settings.jira.token || '';
                jiraOrgInput.value = data.settings.jira.org || '';
            }

            // Close modal after a short delay
            setTimeout(() => {
                closeSettingsModal();
            }, 1500);
        } else {
            showStatus(data.error || 'Failed to save settings', false);
        }
    } catch (err) {
        showStatus('Failed to connect to server', false);
        console.error(err);
    } finally {
        saveSettings.disabled = false;
        saveSettings.textContent = 'Save Settings';
    }
}

// Event Listeners
sendButton.addEventListener('click', sendMessage);

messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        sendMessage();
    }
});

settingsButton.addEventListener('click', openSettingsModal);
closeModal.addEventListener('click', closeSettingsModal);
cancelSettings.addEventListener('click', closeSettingsModal);
saveSettings.addEventListener('click', saveSettingsToServer);

// Close modal when clicking outside
settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) {
        closeSettingsModal();
    }
});

// Close modal with Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && settingsModal.classList.contains('active')) {
        closeSettingsModal();
    }
});

messageInput.focus();
