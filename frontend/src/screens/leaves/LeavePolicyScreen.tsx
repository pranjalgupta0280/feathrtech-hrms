import React, { useState, useEffect, useCallback } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    TextInput,
    ActivityIndicator,
    Alert,
    RefreshControl,
    Platform,
    Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import * as DocumentPicker from 'expo-document-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

interface LeavePolicyData {
    id: string;
    companyId?: string | null;
    title: string;
    version: string;
    effectiveDate?: string | null;
    content: string;
    documentUrl?: string | null;
    fileName?: string | null;
    updatedByName?: string | null;
    updatedAt?: string;
    isDefault?: boolean;
}

export default function LeavePolicyScreen({ navigation }: { navigation?: any }) {
    const [policy, setPolicy] = useState<LeavePolicyData | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [isSuperAdmin, setIsSuperAdmin] = useState(false);

    // Edit Mode State
    const [isEditing, setIsEditing] = useState(false);
    const [editTab, setEditTab] = useState<'type' | 'pdf'>('type');
    const [titleInput, setTitleInput] = useState('');
    const [versionInput, setVersionInput] = useState('');
    const [effectiveDateInput, setEffectiveDateInput] = useState('');
    const [contentInput, setContentInput] = useState('');
    const [documentUrl, setDocumentUrl] = useState<string | null>(null);
    const [fileName, setFileName] = useState<string | null>(null);
    const [scrapingPdf, setScrapingPdf] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        checkUserRole();
        fetchPolicy();
    }, []);

    const checkUserRole = async () => {
        try {
            const rawUser = await AsyncStorage.getItem('user');
            if (rawUser) {
                const u = JSON.parse(rawUser);
                setIsSuperAdmin(u.role === 'Super Admin');
            }
        } catch {
            setIsSuperAdmin(false);
        }
    };

    const fetchPolicy = useCallback(async () => {
        try {
            setLoading(true);
            const res = await apiClient.get('/leaves/policy');
            if (res.data) {
                setPolicy(res.data);
                setTitleInput(res.data.title || 'Company Leave Policy');
                setVersionInput(res.data.version || 'v1.0');
                setEffectiveDateInput(res.data.effectiveDate || '2026-01-01');
                setContentInput(res.data.content || '');
                setDocumentUrl(res.data.documentUrl || null);
                setFileName(res.data.fileName || null);
            }
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to load leave policy');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    const onRefresh = () => {
        setRefreshing(true);
        fetchPolicy();
    };

    const handlePickPdf = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: 'application/pdf',
                copyToCacheDirectory: true,
            });

            if (result.canceled || !result.assets || result.assets.length === 0) {
                return;
            }

            const asset = result.assets[0];
            setScrapingPdf(true);

            const formData = new FormData();
            formData.append('file', {
                uri: asset.uri,
                name: asset.name || 'leave_policy.pdf',
                type: 'application/pdf',
            } as any);

            const res = await apiClient.post('/leaves/policy/upload-pdf', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });

            if (res.data) {
                const scrapedText = res.data.text || '';
                setContentInput(scrapedText);
                setDocumentUrl(res.data.documentUrl || null);
                setFileName(res.data.fileName || asset.name);
                setEditTab('type'); // Switch to editor so admin can review scraped text
                Alert.alert(
                    'PDF Scraped Successfully',
                    `Extracted ${res.data.numPages || 1} page(s) from "${asset.name}". You can now review and refine the text below before saving.`,
                );
            }
        } catch (err: any) {
            Alert.alert('Scraping Failed', err.response?.data?.message || 'Unable to parse PDF text');
        } finally {
            setScrapingPdf(false);
        }
    };

    const handleSavePolicy = async () => {
        if (!contentInput.trim()) {
            Alert.alert('Validation', 'Policy content cannot be empty.');
            return;
        }

        try {
            setSaving(true);
            const res = await apiClient.post('/leaves/policy', {
                title: titleInput.trim() || 'Company Leave Policy',
                version: versionInput.trim() || 'v1.0',
                effectiveDate: effectiveDateInput.trim() || new Date().toISOString().split('T')[0],
                content: contentInput.trim(),
                documentUrl,
                fileName,
            });

            Alert.alert('Published', res.data?.message || 'Leave policy updated successfully!');
            setIsEditing(false);
            fetchPolicy();
        } catch (err: any) {
            Alert.alert('Save Failed', err.response?.data?.message || 'Failed to update leave policy');
        } finally {
            setSaving(false);
        }
    };

    const handleOpenOriginalPdf = () => {
        if (!policy?.documentUrl) return;
        const fullUrl = policy.documentUrl.startsWith('http')
            ? policy.documentUrl
            : `http://localhost:4000${policy.documentUrl}`;
        Linking.openURL(fullUrl).catch(() => {
            Alert.alert('File Link', `Document available at:\n${fullUrl}`);
        });
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* Top Bar */}
            <View style={styles.topBar}>
                <View style={styles.topBarLeft}>
                    {navigation?.canGoBack() && (
                        <TouchableOpacity
                            style={styles.backBtn}
                            onPress={() => navigation.goBack()}
                            activeOpacity={0.7}
                        >
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M19 12H5M12 19l-7-7 7-7" />
                            </Svg>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text style={styles.topTitle}>Leave Policy</Text>
                        <Text style={styles.topSub}>Rules, entitlements & workflow guidelines</Text>
                    </View>
                </View>

                {isSuperAdmin && (
                    <TouchableOpacity
                        style={[styles.editModeBtn, isEditing && styles.editModeBtnActive]}
                        onPress={() => {
                            if (isEditing) {
                                setIsEditing(false);
                            } else {
                                setIsEditing(true);
                                setEditTab('type');
                            }
                        }}
                        activeOpacity={0.8}
                    >
                        <Text style={[styles.editModeBtnText, isEditing && styles.editModeBtnTextActive]}>
                            {isEditing ? '✕ Cancel' : '✏️ Edit Policy'}
                        </Text>
                    </TouchableOpacity>
                )}
            </View>

            {loading ? (
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text style={styles.loadingText}>Loading leave policy...</Text>
                </View>
            ) : isEditing ? (
                /* ================= EDIT MODE (SUPER ADMIN ONLY) ================= */
                <ScrollView
                    style={styles.container}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Method Switcher Tabs: Type vs PDF */}
                    <View style={styles.tabSwitcher}>
                        <TouchableOpacity
                            style={[styles.tabButton, editTab === 'type' && styles.tabButtonActive]}
                            onPress={() => setEditTab('type')}
                            activeOpacity={0.7}
                        >
                            <Text style={[styles.tabButtonText, editTab === 'type' && styles.tabButtonTextActive]}>
                                ✍️ Type Directly
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.tabButton, editTab === 'pdf' && styles.tabButtonActive]}
                            onPress={() => setEditTab('pdf')}
                            activeOpacity={0.7}
                        >
                            <Text style={[styles.tabButtonText, editTab === 'pdf' && styles.tabButtonTextActive]}>
                                📄 Upload & Scrape PDF
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {editTab === 'pdf' ? (
                        /* PDF UPLOAD & SCRAPE ZONE */
                        <View style={styles.pdfCard}>
                            <Text style={styles.cardSectionTitle}>Upload Policy Document (PDF)</Text>
                            <Text style={styles.cardSectionSub}>
                                Upload an existing leave policy PDF. The system will extract and format the text automatically so you can review and publish it.
                            </Text>

                            <TouchableOpacity
                                style={styles.dropZone}
                                onPress={handlePickPdf}
                                disabled={scrapingPdf}
                                activeOpacity={0.8}
                            >
                                {scrapingPdf ? (
                                    <View style={styles.scrapingState}>
                                        <ActivityIndicator size="small" color="#2563eb" />
                                        <Text style={styles.scrapingText}>Scraping data from PDF document...</Text>
                                    </View>
                                ) : (
                                    <View style={styles.dropZoneContent}>
                                        <Text style={styles.dropZoneIcon}>📥</Text>
                                        <Text style={styles.dropZoneTitle}>Tap to Browse PDF</Text>
                                        <Text style={styles.dropZoneHint}>Supports official company HR policy PDFs up to 10 MB</Text>
                                    </View>
                                )}
                            </TouchableOpacity>

                            {fileName && (
                                <View style={styles.attachedFileBadge}>
                                    <Text style={styles.attachedFileText}>📎 Current Attached File: {fileName}</Text>
                                </View>
                            )}
                        </View>
                    ) : null}

                    {/* METADATA FIELDS */}
                    <View style={styles.metaFormCard}>
                        <Text style={styles.cardSectionTitle}>Policy Details</Text>

                        <Text style={styles.fieldLabel}>Policy Title</Text>
                        <TextInput
                            style={styles.textInput}
                            value={titleInput}
                            onChangeText={setTitleInput}
                            placeholder="e.g. FeathrTech Leave Policy 2026"
                            placeholderTextColor="#94a3b8"
                        />

                        <View style={styles.twoColRow}>
                            <View style={styles.halfCol}>
                                <Text style={styles.fieldLabel}>Version</Text>
                                <TextInput
                                    style={styles.textInput}
                                    value={versionInput}
                                    onChangeText={setVersionInput}
                                    placeholder="e.g. v2.1"
                                    placeholderTextColor="#94a3b8"
                                />
                            </View>
                            <View style={styles.halfCol}>
                                <Text style={styles.fieldLabel}>Effective Date (YYYY-MM-DD)</Text>
                                <TextInput
                                    style={styles.textInput}
                                    value={effectiveDateInput}
                                    onChangeText={setEffectiveDateInput}
                                    placeholder="2026-01-01"
                                    placeholderTextColor="#94a3b8"
                                />
                            </View>
                        </View>

                        {fileName && (
                            <View style={styles.fileLinkedRow}>
                                <Text style={styles.fileLinkedText}>📎 Scraped Attachment: {fileName}</Text>
                                <TouchableOpacity onPress={() => { setDocumentUrl(null); setFileName(null); }}>
                                    <Text style={styles.removeFileText}>Remove</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>

                    {/* POLICY CONTENT TEXT EDITOR */}
                    <View style={styles.editorCard}>
                        <View style={styles.editorHeaderRow}>
                            <Text style={styles.cardSectionTitle}>Policy Content & Clauses</Text>
                            <Text style={styles.charCount}>{contentInput.length} chars</Text>
                        </View>
                        <TextInput
                            style={styles.contentTextArea}
                            value={contentInput}
                            onChangeText={setContentInput}
                            multiline
                            placeholder="Enter policy markdown, clauses, entitlements, and escalation rules..."
                            placeholderTextColor="#94a3b8"
                            textAlignVertical="top"
                        />
                    </View>

                    {/* SAVE & PUBLISH ACTION */}
                    <TouchableOpacity
                        style={[styles.publishBtn, saving && styles.publishBtnDisabled]}
                        onPress={handleSavePolicy}
                        disabled={saving}
                        activeOpacity={0.8}
                    >
                        {saving ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                            <Text style={styles.publishBtnText}>✓ Save & Publish Leave Policy</Text>
                        )}
                    </TouchableOpacity>

                    <View style={{ height: 40 }} />
                </ScrollView>
            ) : (
                /* ================= READ MODE (SEEN BY ALL) ================= */
                <ScrollView
                    style={styles.container}
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            tintColor="#09090b"
                        />
                    }
                    showsVerticalScrollIndicator={false}
                >
                    {/* Header Summary Card */}
                    <View style={styles.summaryCard}>
                        <View style={styles.summaryTopRow}>
                            <View style={styles.badgeVersion}>
                                <Text style={styles.badgeVersionText}>{policy?.version || 'v1.0'}</Text>
                            </View>
                            {policy?.effectiveDate && (
                                <Text style={styles.effectiveDateText}>
                                    Effective from {policy.effectiveDate}
                                </Text>
                            )}
                        </View>

                        <Text style={styles.policyTitle}>{policy?.title || 'Company Leave Policy'}</Text>
                        <Text style={styles.policySubtitle}>
                            Official corporate guidelines on leave allowances, manager approval tiers, and time-off SLA policies.
                        </Text>

                        {policy?.updatedByName && (
                            <Text style={styles.policyMeta}>
                                Last updated by {policy.updatedByName} on{' '}
                                {policy.updatedAt ? new Date(policy.updatedAt).toLocaleDateString() : 'Active'}
                            </Text>
                        )}

                        {/* PDF Download / View Pill if PDF attached */}
                        {policy?.documentUrl && (
                            <TouchableOpacity
                                style={styles.pdfDownloadPill}
                                onPress={handleOpenOriginalPdf}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.pdfDownloadIcon}>📄</Text>
                                <Text style={styles.pdfDownloadText} numberOfLines={1}>
                                    View / Download Original PDF ({policy.fileName || 'Policy Document'})
                                </Text>
                                <Text style={styles.pdfChevron}>›</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    {/* Policy Body Document */}
                    <View style={styles.policyBodyCard}>
                        {policy?.content ? (
                            renderPolicyContent(policy.content)
                        ) : (
                            <Text style={styles.emptyContentText}>
                                No leave policy details available yet.
                            </Text>
                        )}
                    </View>

                    {isSuperAdmin && (
                        <TouchableOpacity
                            style={styles.floatingEditBtn}
                            onPress={() => {
                                setIsEditing(true);
                                setEditTab('type');
                            }}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.floatingEditText}>✏️ Edit Company Leave Policy</Text>
                        </TouchableOpacity>
                    )}

                    <View style={{ height: 40 }} />
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

// Helper to render markdown-like sections cleanly and smoothly without heavy dependencies
function renderPolicyContent(text: string) {
    const lines = text.split('\n');
    return lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
            return <View key={idx} style={{ height: 8 }} />;
        }

        // H1 Heading
        if (trimmed.startsWith('# ')) {
            return (
                <Text key={idx} style={styles.heading1}>
                    {trimmed.replace(/^#\s+/, '')}
                </Text>
            );
        }

        // H2 Heading
        if (trimmed.startsWith('## ')) {
            return (
                <View key={idx} style={styles.heading2Container}>
                    <Text style={styles.heading2}>
                        {trimmed.replace(/^##\s+/, '')}
                    </Text>
                </View>
            );
        }

        // H3 Heading
        if (trimmed.startsWith('### ')) {
            return (
                <Text key={idx} style={styles.heading3}>
                    {trimmed.replace(/^###\s+/, '')}
                </Text>
            );
        }

        // Bullet point
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
            const rawItem = trimmed.replace(/^[-*]\s+/, '');
            // Highlight bold prefixes e.g. **Casual Leave:**
            const boldMatch = rawItem.match(/^\*\*(.*?)\*\*(.*)/);
            if (boldMatch) {
                return (
                    <View key={idx} style={styles.bulletRow}>
                        <Text style={styles.bulletDot}>•</Text>
                        <Text style={styles.bulletText}>
                            <Text style={styles.bulletBold}>{boldMatch[1]}</Text>
                            {boldMatch[2]}
                        </Text>
                    </View>
                );
            }

            return (
                <View key={idx} style={styles.bulletRow}>
                    <Text style={styles.bulletDot}>•</Text>
                    <Text style={styles.bulletText}>{rawItem}</Text>
                </View>
            );
        }

        // Numbered item e.g. 1.
        if (trimmed.match(/^\d+\.\s+/)) {
            const num = trimmed.match(/^\d+\./)?.[0] || '1.';
            const rawItem = trimmed.replace(/^\d+\.\s+/, '');
            const boldMatch = rawItem.match(/^\*\*(.*?)\*\*(.*)/);

            return (
                <View key={idx} style={styles.bulletRow}>
                    <Text style={styles.numberedPrefix}>{num}</Text>
                    <Text style={styles.bulletText}>
                        {boldMatch ? (
                            <>
                                <Text style={styles.bulletBold}>{boldMatch[1]}</Text>
                                {boldMatch[2]}
                            </>
                        ) : (
                            rawItem
                        )}
                    </Text>
                </View>
            );
        }

        // Standard Paragraph
        return (
            <Text key={idx} style={styles.paragraph}>
                {trimmed}
            </Text>
        );
    });
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    topBarLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    backBtn: {
        padding: 6,
        marginRight: 2,
    },
    topTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#09090b',
    },
    topSub: {
        fontSize: 11.5,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 1,
    },
    editModeBtn: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 8,
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
    },
    editModeBtnActive: {
        backgroundColor: '#f1f5f9',
        borderColor: '#cbd5e1',
    },
    editModeBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    editModeBtnTextActive: {
        color: '#475569',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
    },
    loadingContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
    loadingText: {
        fontSize: 13,
        fontWeight: '500',
        color: '#64748b',
    },

    // Summary Card
    summaryCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 14,
    },
    summaryTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    badgeVersion: {
        backgroundColor: '#e0f2fe',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    badgeVersionText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0369a1',
    },
    effectiveDateText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
    },
    policyTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#09090b',
        marginBottom: 4,
    },
    policySubtitle: {
        fontSize: 12.5,
        fontWeight: '500',
        color: '#475569',
        lineHeight: 18,
        marginBottom: 8,
    },
    policyMeta: {
        fontSize: 10.5,
        fontWeight: '500',
        color: '#94a3b8',
    },
    pdfDownloadPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 10,
        marginTop: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        gap: 8,
    },
    pdfDownloadIcon: {
        fontSize: 14,
    },
    pdfDownloadText: {
        flex: 1,
        fontSize: 12,
        fontWeight: '700',
        color: '#0284c7',
    },
    pdfChevron: {
        fontSize: 14,
        color: '#64748b',
        fontWeight: '800',
    },

    // Policy Body Card
    policyBodyCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 16,
    },
    emptyContentText: {
        fontSize: 13,
        color: '#94a3b8',
        fontStyle: 'italic',
        textAlign: 'center',
        marginVertical: 20,
    },

    // Typography
    heading1: {
        fontSize: 17,
        fontWeight: '800',
        color: '#0f172a',
        marginTop: 6,
        marginBottom: 8,
    },
    heading2Container: {
        marginTop: 14,
        marginBottom: 6,
        paddingBottom: 4,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    heading2: {
        fontSize: 14.5,
        fontWeight: '800',
        color: '#1e293b',
    },
    heading3: {
        fontSize: 13,
        fontWeight: '700',
        color: '#334155',
        marginTop: 8,
        marginBottom: 4,
    },
    paragraph: {
        fontSize: 12.5,
        lineHeight: 19,
        color: '#334155',
        marginBottom: 6,
    },
    bulletRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 5,
        paddingLeft: 4,
    },
    bulletDot: {
        fontSize: 13,
        color: '#64748b',
        width: 14,
        marginTop: -1,
    },
    numberedPrefix: {
        fontSize: 12,
        fontWeight: '700',
        color: '#64748b',
        width: 18,
    },
    bulletText: {
        flex: 1,
        fontSize: 12.5,
        lineHeight: 18,
        color: '#334155',
    },
    bulletBold: {
        fontWeight: '700',
        color: '#0f172a',
    },

    floatingEditBtn: {
        backgroundColor: '#09090b',
        paddingVertical: 12,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    floatingEditText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#ffffff',
    },

    // EDIT MODE STYLES
    tabSwitcher: {
        flexDirection: 'row',
        backgroundColor: '#e2e8f0',
        borderRadius: 10,
        padding: 3,
        marginBottom: 14,
    },
    tabButton: {
        flex: 1,
        paddingVertical: 9,
        alignItems: 'center',
        borderRadius: 8,
    },
    tabButtonActive: {
        backgroundColor: '#ffffff',
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
    },
    tabButtonText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b',
    },
    tabButtonTextActive: {
        color: '#09090b',
        fontWeight: '700',
    },
    pdfCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 14,
    },
    cardSectionTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#09090b',
    },
    cardSectionSub: {
        fontSize: 11.5,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 3,
        marginBottom: 12,
        lineHeight: 16,
    },
    dropZone: {
        borderWidth: 1.5,
        borderColor: '#93c5fd',
        borderStyle: 'dashed',
        borderRadius: 12,
        backgroundColor: '#f8fafc',
        paddingVertical: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dropZoneContent: {
        alignItems: 'center',
        gap: 4,
    },
    dropZoneIcon: {
        fontSize: 28,
        marginBottom: 4,
    },
    dropZoneTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    dropZoneHint: {
        fontSize: 11,
        fontWeight: '500',
        color: '#94a3b8',
    },
    scrapingState: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    scrapingText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#2563eb',
    },
    attachedFileBadge: {
        marginTop: 10,
        backgroundColor: '#eff6ff',
        borderRadius: 8,
        paddingVertical: 6,
        paddingHorizontal: 10,
    },
    attachedFileText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#1d4ed8',
    },
    metaFormCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 14,
    },
    fieldLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#64748b',
        marginTop: 8,
        marginBottom: 4,
    },
    textInput: {
        backgroundColor: '#f8fafc',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        paddingHorizontal: 10,
        paddingVertical: 8,
        fontSize: 13,
        color: '#09090b',
        fontWeight: '600',
    },
    twoColRow: {
        flexDirection: 'row',
        gap: 10,
    },
    halfCol: {
        flex: 1,
    },
    fileLinkedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9',
    },
    fileLinkedText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#0284c7',
        flex: 1,
    },
    removeFileText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#dc2626',
        marginLeft: 8,
    },
    editorCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 14,
    },
    editorHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    charCount: {
        fontSize: 11,
        fontWeight: '600',
        color: '#94a3b8',
    },
    contentTextArea: {
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 12,
        fontSize: 12.5,
        lineHeight: 18,
        color: '#09090b',
        minHeight: 260,
    },
    publishBtn: {
        backgroundColor: '#09090b',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        justifyContent: 'center',
    },
    publishBtnDisabled: {
        opacity: 0.6,
    },
    publishBtnText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#ffffff',
    },
});
