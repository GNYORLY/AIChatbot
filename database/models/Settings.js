// database/models/Settings.js
import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema({
    // Using single document pattern with a fixed ID
    _id: {
        type: String,
        default: 'app_settings'
    },
    github: {
        token: {
            type: String,
            default: ''
        },
        org: {
            type: String,
            default: ''
        }
    },
    jira: {
        token: {
            type: String,
            default: ''
        },
        org: {
            type: String,
            default: ''
        },
        email: {
            type: String,
            default: ''
        }
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Update timestamp on save
settingsSchema.pre('save', function() {
    this.updatedAt = new Date();
});

const Settings = mongoose.model('Settings', settingsSchema);

// Get settings, if does not exist create it
export async function getSettings() {
    let settings = await Settings.findById('app_settings');

    if (!settings) {
        settings = await Settings.create({ _id: 'app_settings' });
    }

    return settings;
}

// Update settings
export async function updateSettings(data) {
    const settings = await Settings.findByIdAndUpdate(
        'app_settings',
        {
            $set: {
                'github.token': data.githubToken ?? '',
                'github.org': data.githubOrg ?? '',
                'jira.token': data.jiraToken ?? '',
                'jira.org': data.jiraOrg ?? '',
                'jira.email': data.jiraEmail ?? '',
                updatedAt: new Date()
            }
        },
        {
            new: true,
            upsert: true
        }
    );

    return settings;
}

// Get masked settings for frontend display
export async function getMaskedSettings() {
    const settings = await getSettings();

    return {
        github: {
            token: !!settings.github?.token ? '*********' : '',
            org: settings.github?.org || ''
        },
        jira: {
            token: !!settings.jira?.token ? '*********' : '',
            org: settings.jira?.org || '',
            email: settings.jira?.email || ''
        },
        hasGithubToken: !!settings.github?.token,
        hasJiraToken: !!settings.jira?.token,
        hasJiraEmail: !!settings.jira?.email,
        updatedAt: settings.updatedAt
    };
}
