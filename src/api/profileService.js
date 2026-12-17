import { supabase } from './supabaseClient';

export const profileService = {
    /**
     * Get the logged-in user's profile from Supabase
     */
    async getProfile(userId) {
        try {
            let targetId = userId;
            if (!targetId) {
                const { data: { user } } = await supabase.auth.getUser();
                targetId = user?.id;
            }
            if (!targetId) return null;

            const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', targetId)
                .maybeSingle();

            if (error) {
                console.warn('Could not fetch profile:', error.message);
                return null;
            }
            return data ? { ...data, user_id: data.id } : null;
        } catch (err) {
            console.warn('Could not fetch profile:', err.message);
            return null;
        }
    },

    /**
     * Create or update the logged-in user's student profile in Supabase
     */
    async upsertProfile({ name, branch, year, bio }) {
        const { data: { user }, error: authErr } = await supabase.auth.getUser();
        if (authErr || !user) {
            throw new Error('Authentication required to update profile.');
        }

        const fallbackName = user.user_metadata?.username || user.email?.split('@')[0] || 'Student';
        const payload = {
            id: user.id,
            email: user.email,
            name: (name || '').trim() || fallbackName,
            branch: (branch || '').trim() || 'Computer Science & Engineering',
            year: (year || '').trim() || '3rd Year (Sem 3)',
            bio: (bio || '').trim() || 'Student at Chitkara University exploring technology.',
        };

        const { data, error } = await supabase
            .from('profiles')
            .upsert(payload, { onConflict: 'id' })
            .select('*')
            .single();

        if (error) throw new Error(error.message);
        return { ...data, user_id: data.id };
    },
};
