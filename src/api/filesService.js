import { apiRequest, getToken } from './apiClient';

export const LOCATIONS = [
    { id: 'fee', name: 'FEE-II', description: 'Front End Engineering II' },
    { id: 'opps', name: 'OPPS', description: 'Object Oriented Programming Systems' },
    { id: 'dbms', name: 'DBMS', description: 'Database Management Systems' },
    { id: 'dis', name: 'Discr', description: 'Discrete Mathematics' },
];

export const FILE_STATUSES = [
    {
        id: 'published',
        label: 'Published',
        description: 'Initialized and visible to all students',
        icon: 'public',
        badgeClass: 'bg-tertiary-fixed/60 text-tertiary',
    },
    {
        id: 'pending',
        label: 'Pending Approval',
        description: 'Uploaded by student, awaiting admin initialization',
        icon: 'hourglass_top',
        badgeClass: 'bg-secondary-fixed/60 text-secondary',
    },
    {
        id: 'under_investigation',
        label: 'Under Investigation',
        description: 'Hidden from students due to leak/integrity review',
        icon: 'gavel',
        badgeClass: 'bg-error-container/70 text-error',
    },
    {
        id: 'hidden',
        label: 'Hidden',
        description: 'Unlisted by admin',
        icon: 'visibility_off',
        badgeClass: 'bg-surface-container-high text-on-surface-variant',
    },
];

function normalizeFile(file) {
    if (!file) return null;
    return {
        id: file.id,
        user_id: file.user_id,
        title: file.name,
        subject: file.subject || '',
        location: file.location_id,
        date: file.created_at,
        downloads: Number(file.downloads) || 0,
        uploader: file.uploader || 'Anonymous',
        type: file.file_type || file.name.split('.').pop().toUpperCase(),
        size_bytes: Number(file.size_bytes) || 0,
        storage_path: file.storage_path,
        status: file.status || 'published',
        moderation_note: file.moderation_note || '',
    };
}

/**
 * Service to handle all files and local storage operations via Express API
 */
export const filesService = {
    /**
     * Fetch files from MySQL via Express API
     */
    async fetchFiles(status) {
        const query = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
        const data = await apiRequest(`/api/files${query}`);
        return (data || []).map(normalizeFile);
    },

    /**
     * Fetch a single file by ID
     */
    async fetchFileById(id) {
        try {
            const data = await apiRequest(`/api/files/${encodeURIComponent(id)}`);
            return normalizeFile(data);
        } catch (err) {
            if (err.message.includes('not found') || err.message.includes('404')) {
                return null;
            }
            throw err;
        }
    },

    /**
     * Upload a new resource: stores file in server/uploads/ and creates MySQL record
     */
    async uploadFile({ file, locationId, subject = '' }) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('location_id', locationId);
        formData.append('subject', subject.trim());

        return await apiRequest('/api/files', {
            method: 'POST',
            formData,
        });
    },

    /**
     * Update resource metadata (name, subject, location_id) and optional admin visibility fields
     */
    async updateFile(id, { name, subject, location_id, status, moderation_note }) {
        const updates = {};
        if (name !== undefined) updates.name = name;
        if (subject !== undefined) updates.subject = subject;
        if (location_id !== undefined) updates.location_id = location_id;
        if (status !== undefined) updates.status = status;
        if (moderation_note !== undefined) updates.moderation_note = moderation_note;

        const data = await apiRequest(`/api/files/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: updates,
        });
        return normalizeFile(data);
    },

    /**
     * Delete a resource (both file on disk and row in MySQL)
     */
    async deleteFile(id) {
        await apiRequest(`/api/files/${encodeURIComponent(id)}`, {
            method: 'DELETE',
        });
        return true;
    },

    /**
     * Download file blob, trigger browser save, and return updated download count
     */
    async downloadFile(note) {
        const token = getToken();
        const res = await fetch(`/api/files/${encodeURIComponent(note.id)}/download`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (!res.ok) {
            const contentType = res.headers.get('content-type') || '';
            const payload = contentType.includes('application/json') ? await res.json() : null;
            throw new Error(payload?.error || 'Failed to download file.');
        }

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = note.title;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        return (Number(note.downloads) || 0) + 1;
    },
};
