import { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { apiRequest, getToken, setToken } from '../api/apiClient';
import { profileService } from '../api/profileService';

const AuthContext = createContext(null);

function getInitialResetToken() {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('reset_token') || null;
}

export function AuthProvider({ children }) {
    const [resetToken, setResetToken] = useState(getInitialResetToken);
    const [session, setSession] = useState(null);
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [isRecoveringPassword, setIsRecoveringPassword] = useState(() => Boolean(getInitialResetToken()));

    const refreshProfile = useCallback(async () => {
        if (!getToken()) return;
        try {
            const p = await profileService.getProfile();
            setProfile(p);
        } catch (err) {
            console.warn('Could not load profile in AuthContext:', err);
        }
    }, []);

    useEffect(() => {
        let mounted = true;

        async function initAuth() {
            const token = getToken();
            if (!token) {
                if (mounted) setLoading(false);
                return;
            }

            try {
                const data = await apiRequest('/api/auth/me');
                if (mounted) {
                    setSession({ token });
                    setUser(data.user || null);
                    setProfile(data.profile || null);
                }
            } catch {
                setToken(null);
                if (mounted) {
                    setSession(null);
                    setUser(null);
                    setProfile(null);
                }
            } finally {
                if (mounted) setLoading(false);
            }
        }

        initAuth();
        return () => {
            mounted = false;
        };
    }, []);

    const signIn = async (email, password) => {
        const data = await apiRequest('/api/auth/signin', {
            method: 'POST',
            body: { email, password },
        });
        setToken(data.token);
        setSession({ token: data.token });
        setUser(data.user);
        setProfile(data.profile || null);
        return data;
    };

    const signUp = async (email, password, username) => {
        const data = await apiRequest('/api/auth/signup', {
            method: 'POST',
            body: { email, password, username },
        });
        setToken(data.token);
        setSession({ token: data.token });
        setUser(data.user);
        setProfile(data.profile || null);
        return data;
    };

    const signOut = async () => {
        setToken(null);
        setSession(null);
        setUser(null);
        setProfile(null);
    };

    const resetPassword = async (email) => {
        await apiRequest('/api/auth/forgot-password', {
            method: 'POST',
            body: { email },
        });
        return true;
    };

    const updatePassword = useCallback(async (newPassword) => {
        if (resetToken) {
            await apiRequest('/api/auth/reset-password', {
                method: 'POST',
                body: { token: resetToken, password: newPassword },
            });
            setResetToken(null);
        } else {
            await apiRequest('/api/auth/update-password', {
                method: 'POST',
                body: { password: newPassword },
            });
        }
        return true;
    }, [resetToken]);

    const switchDemoRole = useCallback(async (role) => {
        const data = await apiRequest('/api/auth/demo-role', {
            method: 'POST',
            body: { role },
        });
        setToken(data.token);
        setSession({ token: data.token });
        setUser(data.user);
        return data.user;
    }, []);

    const isAdmin = user?.role === 'admin';
    const isDemoAdminUser = user?.email?.toLowerCase() === 'admin@campusvolt.com';

    const value = useMemo(() => ({
        session,
        user,
        profile,
        loading,
        isAdmin,
        isDemoAdminUser,
        isRecoveringPassword,
        setIsRecoveringPassword,
        resetToken,
        signIn,
        signUp,
        signOut,
        resetPassword,
        updatePassword,
        refreshProfile,
        switchDemoRole,
    }), [session, user, profile, loading, isAdmin, isDemoAdminUser, isRecoveringPassword, resetToken, updatePassword, refreshProfile, switchDemoRole]);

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
