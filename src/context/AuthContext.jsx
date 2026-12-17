import { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../api/supabaseClient';
import { profileService } from '../api/profileService';

const AuthContext = createContext(null);

function formatAuthUser(authUser) {
    if (!authUser) return null;
    return {
        ...authUser,
        username: authUser.user_metadata?.username || authUser.email?.split('@')[0] || 'Student',
    };
}

export function AuthProvider({ children }) {
    const [session, setSession] = useState(null);
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [isRecoveringPassword, setIsRecoveringPassword] = useState(false);

    const refreshProfile = useCallback(async (userId) => {
        const p = await profileService.getProfile(userId);
        setProfile(p);
        return p;
    }, []);

    useEffect(() => {
        let mounted = true;

        async function initAuth() {
            try {
                const { data: { session: initialSession } } = await supabase.auth.getSession();
                if (!mounted) return;

                setSession(initialSession);
                setUser(formatAuthUser(initialSession?.user || null));

                if (initialSession?.user?.id) {
                    const p = await profileService.getProfile(initialSession.user.id);
                    if (mounted) {
                        if (p?.is_banned) {
                            await supabase.auth.signOut();
                            setSession(null);
                            setUser(null);
                            setProfile(null);
                        } else {
                            setProfile(p);
                        }
                    }
                }
            } catch (err) {
                console.warn('Error initializing Supabase auth:', err);
            } finally {
                if (mounted) setLoading(false);
            }
        }

        initAuth();

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
            if (!mounted) return;
            if (event === 'PASSWORD_RECOVERY') {
                setIsRecoveringPassword(true);
            }
            setSession(nextSession);
            setUser(formatAuthUser(nextSession?.user || null));
            if (nextSession?.user?.id) {
                profileService.getProfile(nextSession.user.id).then((p) => {
                    if (mounted) setProfile(p);
                });
            } else {
                setProfile(null);
            }
        });

        return () => {
            mounted = false;
            subscription?.unsubscribe();
        };
    }, []);

    const signIn = async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({
            email: email.trim().toLowerCase(),
            password,
        });
        if (error) throw new Error(error.message);

        const p = await profileService.getProfile(data.user.id);
        if (p?.is_banned) {
            await supabase.auth.signOut();
            const reason = p.ban_reason ? ` Reason: ${p.ban_reason}` : '';
            throw new Error(`Your account has been banned.${reason}`);
        }

        setSession(data.session);
        setUser(formatAuthUser(data.user));
        setProfile(p);
        return data;
    };

    const signUp = async (email, password, username) => {
        const cleanEmail = email.trim().toLowerCase();
        const cleanUsername = username.trim();

        const { data, error } = await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: {
                data: { username: cleanUsername },
            },
        });
        if (error) throw new Error(error.message);

        if (data.user && data.session) {
            const { data: profData } = await supabase
                .from('profiles')
                .upsert(
                    {
                        id: data.user.id,
                        email: cleanEmail,
                        name: cleanUsername,
                        branch: 'Computer Science & Engineering',
                        year: '3rd Year (Sem 3)',
                        bio: 'Student at Chitkara University exploring technology.',
                        role: cleanEmail === 'admin@campusvolt.com' ? 'admin' : 'student',
                    },
                    { onConflict: 'id' }
                )
                .select('*')
                .single();

            setSession(data.session);
            setUser(formatAuthUser(data.user));
            setProfile(profData ? { ...profData, user_id: profData.id } : null);
        }

        return data;
    };

    const signOut = async () => {
        const { error } = await supabase.auth.signOut();
        if (error) throw new Error(error.message);
        setSession(null);
        setUser(null);
        setProfile(null);
    };

    const resetPassword = async (email) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
            redirectTo: window.location.origin,
        });
        if (error) throw new Error(error.message);
        return true;
    };

    const updatePassword = useCallback(async (newPassword) => {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw new Error(error.message);
        return true;
    }, []);

    const value = useMemo(() => ({
        session,
        user,
        profile,
        loading,
        isRecoveringPassword,
        setIsRecoveringPassword,
        signIn,
        signUp,
        signOut,
        resetPassword,
        updatePassword,
        refreshProfile,
    }), [session, user, profile, loading, isRecoveringPassword, updatePassword, refreshProfile]);

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
