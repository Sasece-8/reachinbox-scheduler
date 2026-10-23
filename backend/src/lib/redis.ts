import Redis from 'ioredis';
import {env} from '../config/env';
import {logger} from './logger';

export function createRedisConnection(name: string): Redis {
    const connection = new Redis(env.REDIS_URL, {maxRetriesPerRequest: null});

    connection.on('error', (err) => {
        logger.error(`Redis connection error (${name}): ${err.message}`);
    });

    return connection;
}

export const redis = createRedisConnection('app');