import api from './axios.js';

/* Collect-screen order. Without a userId: your own; owners / admins may pass a collector's id. */
const params = (userId) => ({ params: userId ? { userId } : {} });

export const getSequence = (userId) => api.get('/collect-sequence', params(userId));
export const saveSequence = (customerIds, userId) => api.put('/collect-sequence', { customerIds, userId });
export const resetSequence = (userId) => api.delete('/collect-sequence', params(userId));
