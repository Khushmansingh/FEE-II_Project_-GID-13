import { apiRequest } from './apiClient';

export const adminService = {
    async fetchUsers() {
        return await apiRequest('/api/admin/users');
    },

    async setUserBan(userId, { is_banned, ban_reason = '' }) {
        return await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}/ban`, {
            method: 'PATCH',
            body: { is_banned, ban_reason },
        });
    },

    async setUserRole(userId, role) {
        return await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
            method: 'PATCH',
            body: { role },
        });
    },
};
