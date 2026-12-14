import { apiRequest } from './apiClient';

export const profileService = {
    /**
     * Get the logged-in user's profile
     */
    async getProfile() {
        try {
            const data = await apiRequest('/api/profile');
            return data?.profile || null;
        } catch (err) {
            console.warn('Could not fetch profile:', err.message);
            return null;
        }
    },

    /**
     * Create or update the logged-in user's student profile
     */
    async upsertProfile({ name, branch, year, bio }) {
        const data = await apiRequest('/api/profile', {
            method: 'PUT',
            body: { name, branch, year, bio },
        });
        return data.profile;
    },
};
