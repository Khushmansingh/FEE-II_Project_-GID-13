import { supabase, STORAGE_BUCKET } from './supabaseClient';

export const LOCATIONS = [
    { id: 'fee', name: 'FEE-II', description: 'Front End Engineering II' },
    { id: 'opps', name: 'OPPS', description: 'Object Oriented Programming Systems' },
    { id: 'dbms', name: 'DBMS', description: 'Database Management Systems' },
    { id: 'dis', name: 'Discr', description: 'Discrete Mathematics' },
];

function normalizeFile(file) {
    if (!file) return null;
    return {
        id: file.id,
        user_id: file.user_id || null,
        title: file.name,
        subject: file.subject || '',
        location: file.location_id,
        date: file.created_at,
        downloads: Number(file.downloads) || 0,
        uploader: file.uploader || 'Anonymous',
        type: file.file_type || (file.name ? file.name.split('.').pop().toUpperCase() : 'FILE'),
        size_bytes: Number(file.size_bytes) || 0,
        storage_path: file.storage_path,
        status: file.status || 'published',
        moderation_note: file.moderation_note || '',
    };
}

function sanitizeFilename(originalName) {
    const base = (originalName || 'file').split(/[\\/]/).pop();
    const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
    return cleaned || 'file';
}

/**
 * Service to handle all files and storage operations directly via Supabase
 */
export const filesService = {
    /**
     * Fetch all visible files from Supabase
     */
    async fetchFiles() {
        const { data, error } = await supabase
            .from('files')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw new Error(error.message);
        return (data || []).map(normalizeFile);
    },

    /**
     * Fetch a single file by ID from Supabase
     */
    async fetchFileById(id) {
        const { data, error } = await supabase
            .from('files')
            .select('*')
            .eq('id', id)
            .maybeSingle();

        if (error) throw new Error(error.message);
        return normalizeFile(data);
    },

    /**
     * Upload a new resource to Supabase Storage and create a record in public.files
     */
    async uploadFile({ file, locationId, subject = '', uploader }) {
        const { data: { user }, error: authErr } = await supabase.auth.getUser();
        if (authErr || !user) {
            throw new Error('You must be signed in to upload files.');
        }

        const safeName = sanitizeFilename(file.name);
        const ext = safeName.includes('.') ? safeName.split('.').pop().toUpperCase() : 'FILE';
        const storagePath = `${locationId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;

        const { error: uploadErr } = await supabase.storage
            .from(STORAGE_BUCKET)
            .upload(storagePath, file, { upsert: false });

        if (uploadErr) {
            throw new Error(uploadErr.message);
        }

        const uploaderName = (uploader || user.user_metadata?.username || user.email?.split('@')[0] || 'Student').trim();

        const { data, error: dbErr } = await supabase
            .from('files')
            .insert({
                user_id: user.id,
                location_id: locationId,
                name: safeName,
                size_bytes: file.size,
                storage_path: storagePath,
                downloads: 0,
                subject: subject.trim() || null,
                uploader: uploaderName,
                file_type: ext,
                status: 'published',
            })
            .select('*')
            .single();

        if (dbErr) {
            await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]).catch(() => {});
            throw new Error(dbErr.message);
        }

        return normalizeFile(data);
    },

    /**
     * Update resource metadata in Supabase
     */
    async updateFile(id, { name, subject, location_id, status, moderation_note }) {
        const updates = {};
        if (name !== undefined) updates.name = name;
        if (subject !== undefined) updates.subject = subject;
        if (location_id !== undefined) updates.location_id = location_id;
        if (status !== undefined) updates.status = status;
        if (moderation_note !== undefined) updates.moderation_note = moderation_note;

        const { data, error } = await supabase
            .from('files')
            .update(updates)
            .eq('id', id)
            .select('*')
            .single();

        if (error) throw new Error(error.message);
        return data;
    },

    /**
     * Delete a resource from both Supabase DB and Supabase Storage
     */
    async deleteFile(id, storagePath) {
        const { error: dbErr } = await supabase
            .from('files')
            .delete()
            .eq('id', id);

        if (dbErr) throw new Error(dbErr.message);

        if (storagePath) {
            await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]).catch(() => {});
        }
        return true;
    },

    /**
     * Download file blob from Supabase Storage, increment downloads, and trigger browser save
     */
    async downloadFile(note) {
        const { data: blob, error } = await supabase.storage
            .from(STORAGE_BUCKET)
            .download(note.storage_path);

        if (error) {
            throw new Error(error.message || 'Failed to download file from storage.');
        }

        const nextDownloads = (Number(note.downloads) || 0) + 1;
        await supabase
            .from('files')
            .update({ downloads: nextDownloads })
            .eq('id', note.id);

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = note.title;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        return nextDownloads;
    },
};
