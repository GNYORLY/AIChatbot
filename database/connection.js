// database/connection.js
import mongoose from 'mongoose';
import 'dotenv/config';

let isConnected = false;

export async function connectToDatabase() {
    if (isConnected) {
        return;
    }

    const mongoUri = process.env.MONGO_DB_URI;

    if (!mongoUri) {
        throw new Error('MONGO_DB_URI environment variable is required');
    }

    try {
        await mongoose.connect(mongoUri, {
            dbName: 'autonomize'
        });

        isConnected = true;
        console.log('Connected to MongoDB');
    } catch (error) {
        console.error('MongoDB connection error:', error.message);
        throw error;
    }
}

export function getConnectionStatus() {
    return isConnected;
}
