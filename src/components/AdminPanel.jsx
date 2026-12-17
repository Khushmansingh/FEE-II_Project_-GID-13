import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { filesService, LOCATIONS, FILE_STATUSES } from '../api/filesService';
import { adminService } from '../api/adminService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatBytes, formatDate } from '../utils/formatters';
import Button from './common/Button';
import Tabs from './common/Tabs';
import LoadingSpinner from './common/LoadingSpinner';
import EmptyState from './common/EmptyState';
import ConfirmationModal from './common/ConfirmationModal';
import EditResourceModal from './forms/EditResourceModal';
import Modal from './common/Modal';
import Input from './common/Input';

export function AdminPanel() {
    const { user, isAdmin } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState('resources');
    const [files, setFiles] = useState([]);
    const [users, setUsers] = useState([]);
    const [statusFilter, setStatusFilter] = useState('all');
    const [isLoading, setIsLoading] = useState(() => isAdmin);

    // Modals
    const [editingNote, setEditingNote] = useState(null);
    const [deletingNote, setDeletingNote] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const [banTarget, setBanTarget] = useState(null);
    const [banReason, setBanReason] = useState('');
    const [isUpdatingUser, setIsUpdatingUser] = useState(false);

    useEffect(() => {
        if (!isAdmin) {
            return;
        }

        let ignore = false;
        async function loadAdminData() {
            try {
                const [allFiles, allUsers] = await Promise.all([
                    filesService.fetchFiles(),
                    adminService.fetchUsers(),
                ]);
                if (!ignore) {
                    setFiles(allFiles);
                    setUsers(allUsers);
                }
            } catch (err) {
                if (!ignore) {
                    toast.error('Failed to load admin data: ' + err.message);
                }
            } finally {
                if (!ignore) {
                    setIsLoading(false);
                }
            }
        }

        loadAdminData();
        return () => {
            ignore = true;
        };
    }, [isAdmin, toast]);

    const filteredFiles = useMemo(() => {
        if (statusFilter === 'all') return files;
        return files.filter(f => f.status === statusFilter);
    }, [files, statusFilter]);

    const statusCounts = useMemo(() => {
        const counts = { all: files.length, pending: 0, published: 0, under_investigation: 0, hidden: 0 };
        files.forEach(f => {
            if (counts[f.status] !== undefined) counts[f.status]++;
        });
        return counts;
    }, [files]);

    const handleQuickStatus = async (note, nextStatus, moderationNote) => {
        try {
            const payload = { status: nextStatus };
            if (moderationNote !== undefined) {
                payload.moderation_note = moderationNote;
            }
            const updated = await filesService.updateFile(note.id, payload);
            setFiles(prev => prev.map(f => f.id === updated.id ? updated : f));
            const meta = FILE_STATUSES.find(s => s.id === nextStatus);
            toast.success(`"${note.title}" marked as ${meta?.label || nextStatus}`);
        } catch (err) {
            toast.error('Failed to update status: ' + err.message);
        }
    };

    const handleDeleteFile = async () => {
        if (!deletingNote) return;
        setIsDeleting(true);
        try {
            await filesService.deleteFile(deletingNote.id);
            setFiles(prev => prev.filter(f => f.id !== deletingNote.id));
            toast.success('Resource deleted permanently');
            setDeletingNote(null);
        } catch (err) {
            toast.error('Delete failed: ' + err.message);
        } finally {
            setIsDeleting(false);
        }
    };

    const handleConfirmBan = async (e) => {
        e.preventDefault();
        if (!banTarget) return;
        setIsUpdatingUser(true);
        try {
            const updated = await adminService.setUserBan(banTarget.id, {
                is_banned: true,
                ban_reason: banReason.trim(),
            });
            setUsers(prev => prev.map(u => u.id === updated.id ? { ...u, ...updated } : u));
            toast.success(`Banned ${banTarget.email}`);
            setBanTarget(null);
            setBanReason('');
        } catch (err) {
            toast.error('Failed to ban user: ' + err.message);
        } finally {
            setIsUpdatingUser(false);
        }
    };

    const handleUnban = async (targetUser) => {
        setIsUpdatingUser(true);
        try {
            const updated = await adminService.setUserBan(targetUser.id, { is_banned: false });
            setUsers(prev => prev.map(u => u.id === updated.id ? { ...u, ...updated } : u));
            toast.success(`Unbanned ${targetUser.email}`);
        } catch (err) {
            toast.error('Failed to unban user: ' + err.message);
        } finally {
            setIsUpdatingUser(false);
        }
    };

    const handleToggleUserRole = async (targetUser) => {
        const nextRole = targetUser.role === 'admin' ? 'student' : 'admin';
        setIsUpdatingUser(true);
        try {
            await adminService.setUserRole(targetUser.id, nextRole);
            setUsers(prev => prev.map(u => u.id === targetUser.id ? { ...u, role: nextRole } : u));
            toast.success(`Updated ${targetUser.username} to ${nextRole}`);
        } catch (err) {
            toast.error('Failed to update role: ' + err.message);
        } finally {
            setIsUpdatingUser(false);
        }
    };

    if (!isAdmin) {
        return (
            <EmptyState
                icon="lock"
                title="Admin Access Required"
                description="Switch to the Admin role or sign in with an administrator account to access moderation tools."
                actionLabel="Back to Dashboard"
                actionIcon="dashboard"
                onAction={() => navigate('/dashboard')}
            />
        );
    }

    if (isLoading) {
        return <LoadingSpinner fullPage message="Loading Admin Moderation Panel..." />;
    }

    const panelTabs = [
        { id: 'resources', label: `Resources (${files.length})`, icon: 'folder_managed' },
        { id: 'users', label: `Users (${users.length})`, icon: 'group' },
    ];

    return (
        <div className="flex flex-col w-full gap-6 pb-16 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <span className="font-label-sm uppercase tracking-wider text-tertiary font-bold text-xs">
                        Moderation &amp; Governance
                    </span>
                    <h1 className="font-headline-lg text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                        Admin Control Panel
                    </h1>
                    <p className="font-body-md text-sm text-on-surface-variant">
                        Initialize pending student uploads, investigate leaks, edit or remove files, and manage user access.
                    </p>
                </div>

                <Tabs tabs={panelTabs} activeTab={activeTab} onTabChange={setActiveTab} />
            </div>

            {activeTab === 'resources' ? (
                <>
                    {/* Status filter bar */}
                    <div className="flex flex-wrap items-center gap-2">
                        {[
                            { id: 'all', label: `All (${statusCounts.all})` },
                            ...FILE_STATUSES.map(s => ({
                                id: s.id,
                                label: `${s.label} (${statusCounts[s.id] || 0})`,
                            })),
                        ].map(item => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setStatusFilter(item.id)}
                                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                                    statusFilter === item.id
                                        ? 'bg-primary text-on-primary shadow-xs'
                                        : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container border border-surface-container'
                                }`}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    {filteredFiles.length === 0 ? (
                        <EmptyState
                            icon="inventory_2"
                            title="No resources in this status"
                            description="There are currently no uploaded files matching this visibility filter."
                        />
                    ) : (
                        <div className="bg-surface-container-lowest rounded-2xl shadow-xs border border-surface-container overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-surface-container bg-surface-container-low/50 text-xs font-semibold text-outline uppercase tracking-wider">
                                            <th className="py-3 px-4">Resource</th>
                                            <th className="py-3 px-4">Uploader</th>
                                            <th className="py-3 px-4">Category</th>
                                            <th className="py-3 px-4">Visibility</th>
                                            <th className="py-3 px-4 text-right">Admin Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-surface-container text-sm">
                                        {filteredFiles.map(note => {
                                            const loc = LOCATIONS.find(l => l.id === note.location);
                                            const statusMeta = FILE_STATUSES.find(s => s.id === note.status) || FILE_STATUSES[0];

                                            return (
                                                <tr key={note.id} className="hover:bg-surface-container-low transition-colors">
                                                    <td className="py-3.5 px-4">
                                                        <Link
                                                            to={`/notes/${note.id}`}
                                                            className="font-semibold text-on-surface hover:text-primary transition-colors block truncate max-w-xs"
                                                        >
                                                            {note.title}
                                                        </Link>
                                                        <span className="text-xs text-outline">
                                                            {formatBytes(note.size_bytes)} · {formatDate(note.date)}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-4 text-xs text-on-surface-variant">
                                                        {note.uploader}
                                                    </td>
                                                    <td className="py-3.5 px-4">
                                                        <span className="px-2 py-0.5 rounded-md bg-surface-container text-xs font-semibold">
                                                            {loc?.name || note.location}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-4">
                                                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 ${statusMeta.badgeClass}`}>
                                                            <span className="material-symbols-outlined text-xs">{statusMeta.icon}</span>
                                                            {statusMeta.label}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right">
                                                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                                            {note.status !== 'published' && (
                                                                <Button
                                                                    size="sm"
                                                                    variant="primary"
                                                                    icon="check_circle"
                                                                    onClick={() => handleQuickStatus(note, 'published', null)}
                                                                >
                                                                    Initialize
                                                                </Button>
                                                            )}
                                                            {note.status !== 'under_investigation' && (
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    icon="gavel"
                                                                    onClick={() => handleQuickStatus(note, 'under_investigation', 'Flagged for leak investigation')}
                                                                >
                                                                    Investigate
                                                                </Button>
                                                            )}
                                                            {note.status !== 'hidden' && (
                                                                <Button
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    icon="visibility_off"
                                                                    onClick={() => handleQuickStatus(note, 'hidden')}
                                                                >
                                                                    Hide
                                                                </Button>
                                                            )}
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                icon="edit"
                                                                onClick={() => setEditingNote(note)}
                                                            >
                                                                Edit
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="danger"
                                                                icon="delete"
                                                                onClick={() => setDeletingNote(note)}
                                                            >
                                                                Delete
                                                            </Button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            ) : (
                <div className="bg-surface-container-lowest rounded-2xl shadow-xs border border-surface-container overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-surface-container bg-surface-container-low/50 text-xs font-semibold text-outline uppercase tracking-wider">
                                    <th className="py-3 px-4">User</th>
                                    <th className="py-3 px-4">Role</th>
                                    <th className="py-3 px-4">Uploads</th>
                                    <th className="py-3 px-4">Status</th>
                                    <th className="py-3 px-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-surface-container text-sm">
                                {users.map(u => {
                                    const isSelf = u.id === user?.id;
                                    const isDemoAdmin = u.email?.toLowerCase() === 'admin@campusvolt.com';

                                    return (
                                        <tr key={u.id} className="hover:bg-surface-container-low transition-colors">
                                            <td className="py-3.5 px-4">
                                                <div className="font-semibold text-on-surface">{u.display_name || u.username}</div>
                                                <div className="text-xs text-outline">{u.email}</div>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                                                    u.role === 'admin'
                                                        ? 'bg-tertiary-fixed/60 text-tertiary'
                                                        : 'bg-primary-fixed/50 text-primary'
                                                }`}>
                                                    {u.role}
                                                </span>
                                            </td>
                                            <td className="py-3.5 px-4 text-xs font-medium text-on-surface-variant">
                                                {u.upload_count} files
                                            </td>
                                            <td className="py-3.5 px-4">
                                                {u.is_banned ? (
                                                    <div>
                                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-error-container text-error">
                                                            Banned
                                                        </span>
                                                        {u.ban_reason && (
                                                            <p className="text-[11px] text-outline mt-1 max-w-xs truncate">
                                                                {u.ban_reason}
                                                            </p>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-tertiary-fixed/40 text-tertiary">
                                                        Active
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-4 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    {!isSelf && !isDemoAdmin && (
                                                        <>
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                icon="swap_horiz"
                                                                disabled={isUpdatingUser}
                                                                onClick={() => handleToggleUserRole(u)}
                                                            >
                                                                {u.role === 'admin' ? 'Set Student' : 'Set Admin'}
                                                            </Button>
                                                            {u.is_banned ? (
                                                                <Button
                                                                    size="sm"
                                                                    variant="primary"
                                                                    icon="check_circle"
                                                                    disabled={isUpdatingUser}
                                                                    onClick={() => handleUnban(u)}
                                                                >
                                                                    Unban
                                                                </Button>
                                                            ) : (
                                                                <Button
                                                                    size="sm"
                                                                    variant="danger"
                                                                    icon="block"
                                                                    disabled={isUpdatingUser}
                                                                    onClick={() => {
                                                                        setBanTarget(u);
                                                                        setBanReason('');
                                                                    }}
                                                                >
                                                                    Ban User
                                                                </Button>
                                                            )}
                                                        </>
                                                    )}
                                                    {(isSelf || isDemoAdmin) && (
                                                        <span className="text-xs text-outline italic">
                                                            {isSelf ? 'Current session' : 'Demo admin'}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Edit Resource Modal */}
            {editingNote && (
                <EditResourceModal
                    isOpen={!!editingNote}
                    onClose={() => setEditingNote(null)}
                    note={editingNote}
                    onSuccess={(updated) => {
                        setFiles(prev => prev.map(f => f.id === updated.id ? updated : f));
                    }}
                />
            )}

            {/* Delete Confirmation Modal */}
            <ConfirmationModal
                isOpen={!!deletingNote}
                onClose={() => setDeletingNote(null)}
                onConfirm={handleDeleteFile}
                isConfirming={isDeleting}
                title="Delete Resource?"
                message={`Are you sure you want to permanently delete "${deletingNote?.title}"?`}
            />

            {/* Ban User Modal */}
            <Modal
                isOpen={!!banTarget}
                onClose={() => setBanTarget(null)}
                title={`Ban ${banTarget?.username || 'User'}?`}
                description={`This will immediately block ${banTarget?.email} from signing in or accessing Campus Vault.`}
                maxWidth="max-w-md"
            >
                <form onSubmit={handleConfirmBan} className="flex flex-col gap-4">
                    <Input
                        label="Ban Reason"
                        value={banReason}
                        onChange={(e) => setBanReason(e.target.value)}
                        placeholder="e.g. Uploaded leaked exam material"
                        helperText="Optional reason shown to the user"
                    />
                    <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-container">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setBanTarget(null)}
                            disabled={isUpdatingUser}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="danger"
                            icon="block"
                            isLoading={isUpdatingUser}
                        >
                            Confirm Ban
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}

export default AdminPanel;
