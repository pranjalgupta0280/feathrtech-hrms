import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    KeyboardAvoidingView,
    Keyboard,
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
    const scrollViewRef = useRef<any>(null);
    const [keyboardHeight, setKeyboardHeight] = useState(0);

    useEffect(() => {
        const showSub = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
            (e) => setKeyboardHeight(e?.endCoordinates?.height ?? 320)
        );
        const hideSub = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
            () => setKeyboardHeight(0)
        );
        return () => { showSub.remove(); hideSub.remove(); };
    }, []);

    const scrollToInput = useCallback(() => {
        setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 150);
    }, []);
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
                setEffectiveDateInput(res.data.effectiveDate || '');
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
            : `${apiClient.defaults.baseURL || ''}${policy.documentUrl}`;
        Linking.openURL(fullUrl).catch(() => {
            Alert.alert('File Link', `Document available at:\n${fullUrl}`);
        });
    };

    return (
        <SafeAreaView className="flex-1 bg-slate-50">
            {/* Top Bar */}
            <View className="flex-row items-center justify-between px-4 py-3 bg-white border-b border-slate-100">
                <View className="flex-row items-center gap-2.5 flex-1">
                    {navigation?.canGoBack() && (
                        <TouchableOpacity
                            className="p-1.5 mr-0.5"
                            onPress={() => navigation.goBack()}
                            activeOpacity={0.7}
                        >
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M19 12H5M12 19l-7-7 7-7" />
                            </Svg>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text className="text-lg font-extrabold text-zinc-950">Leave Policy</Text>
                        <Text className="text-[11.5px] font-medium text-slate-500 mt-px">Rules, entitlements & workflow guidelines</Text>
                    </View>
                </View>

                {isSuperAdmin && (
                    <TouchableOpacity
                        className={isEditing ? "py-1.5 px-3 rounded-lg bg-slate-100 border border-slate-300" : "py-1.5 px-3 rounded-lg bg-blue-50 border border-blue-200"}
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
                        <Text className={isEditing ? "text-xs font-bold text-slate-600" : "text-xs font-bold text-blue-700"}>
                            {isEditing ? '✕ Cancel' : '✏️ Edit Policy'}
                        </Text>
                    </TouchableOpacity>
                )}
            </View>

            {loading ? (
                <View className="flex-1 items-center justify-center gap-2.5">
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text className="text-[13px] font-medium text-slate-500">Loading leave policy...</Text>
                </View>
            ) : isEditing ? (
                /* ================= EDIT MODE (SUPER ADMIN ONLY) ================= */
                <KeyboardAvoidingView
                    className="flex-1"
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
                >
                    <ScrollView
                        ref={scrollViewRef}
                        className="flex-1"
                        contentContainerClassName="p-4 flex-grow"
                        contentContainerStyle={{ paddingBottom: keyboardHeight > 0 ? keyboardHeight + 100 : 160 }}
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode="none"
                        showsVerticalScrollIndicator={false}
                    >
                        {/* Method Switcher Tabs: Type vs PDF */}
                        <View className="flex-row bg-slate-200 rounded-xl p-[3px] mb-3.5">
                            <TouchableOpacity
                                className={editTab === "type" ? "flex-1 py-2.5 items-center rounded-lg bg-white" : "flex-1 py-2.5 items-center rounded-lg"}
                                onPress={() => setEditTab('type')}
                                activeOpacity={0.7}
                            >
                                <Text className={editTab === "type" ? "text-xs font-semibold text-zinc-950" : "text-xs font-semibold text-slate-500"}>
                                    ✍️ Type Directly
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                className={editTab === "pdf" ? "flex-1 py-2.5 items-center rounded-lg bg-white" : "flex-1 py-2.5 items-center rounded-lg"}
                                onPress={() => setEditTab('pdf')}
                                activeOpacity={0.7}
                            >
                                <Text className={editTab === "pdf" ? "text-xs font-semibold text-zinc-950" : "text-xs font-semibold text-slate-500"}>
                                    📄 Upload & Scrape PDF
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {editTab === 'pdf' ? (
                            /* PDF UPLOAD & SCRAPE ZONE */
                            <View className="bg-white rounded-2xl p-4 border border-slate-200 mb-3.5">
                                <Text className="text-sm font-extrabold text-zinc-950">Upload Policy Document (PDF)</Text>
                                <Text className="text-[11.5px] font-medium text-slate-500 mt-1 mb-3 leading-4">
                                    Upload an existing leave policy PDF. The system will extract and format the text automatically so you can review and publish it.
                                </Text>

                                <TouchableOpacity
                                    className="border-[1.5px] border-blue-300 border-dashed rounded-xl bg-slate-50 py-6 items-center justify-center"
                                    onPress={handlePickPdf}
                                    disabled={scrapingPdf}
                                    activeOpacity={0.8}
                                >
                                    {scrapingPdf ? (
                                        <View className="flex-row items-center gap-2">
                                            <ActivityIndicator size="small" color="#2563eb" />
                                            <Text className="text-xs font-semibold text-blue-600">Scraping data from PDF document...</Text>
                                        </View>
                                    ) : (
                                        <View className="items-center gap-1">
                                            <Text className="text-[28px] mb-1">📥</Text>
                                            <Text className="text-sm font-bold text-blue-700">Tap to Browse PDF</Text>
                                            <Text className="text-[11px] font-medium text-slate-400">Supports official company HR policy PDFs up to 10 MB</Text>
                                        </View>
                                    )}
                                </TouchableOpacity>

                                {fileName && (
                                    <View className="mt-2.5 bg-blue-50 rounded-lg py-1.5 px-2.5">
                                        <Text className="text-[11px] font-semibold text-blue-700">📎 Current Attached File: {fileName}</Text>
                                    </View>
                                )}
                            </View>
                        ) : null}

                        {/* METADATA FIELDS */}
                        <View className="bg-white rounded-2xl p-4 border border-slate-200 mb-3.5">
                            <Text className="text-sm font-extrabold text-zinc-950">Policy Details</Text>

                            <Text className="text-[11px] font-bold text-slate-500 mt-2 mb-1">Policy Title</Text>
                            <TextInput
                                className="bg-slate-50 rounded-lg border border-slate-200 px-2.5 py-2 text-[13px] text-zinc-950 font-semibold"
                                value={titleInput}
                                onChangeText={setTitleInput}
                                placeholder="e.g. FeathrTech Leave Policy 2026"
                                placeholderTextColor="#94a3b8"
                            />

                            <View className="flex-row gap-2.5">
                                <View className="flex-1">
                                    <Text className="text-[11px] font-bold text-slate-500 mt-2 mb-1">Version</Text>
                                    <TextInput
                                        className="bg-slate-50 rounded-lg border border-slate-200 px-2.5 py-2 text-[13px] text-zinc-950 font-semibold"
                                        value={versionInput}
                                        onChangeText={setVersionInput}
                                        placeholder="e.g. v2.1"
                                        placeholderTextColor="#94a3b8"
                                    />
                                </View>
                                <View className="flex-1">
                                    <Text className="text-[11px] font-bold text-slate-500 mt-2 mb-1">Effective Date (YYYY-MM-DD)</Text>
                                    <TextInput
                                        className="bg-slate-50 rounded-lg border border-slate-200 px-2.5 py-2 text-[13px] text-zinc-950 font-semibold"
                                        value={effectiveDateInput}
                                        onChangeText={setEffectiveDateInput}
                                        placeholder="2026-01-01"
                                        placeholderTextColor="#94a3b8"
                                    />
                                </View>
                            </View>

                            {fileName && (
                                <View className="flex-row items-center justify-between mt-2.5 pt-2 border-t border-slate-100">
                                    <Text className="text-[11px] font-semibold text-sky-600 flex-1">📎 Scraped Attachment: {fileName}</Text>
                                    <TouchableOpacity onPress={() => { setDocumentUrl(null); setFileName(null); }}>
                                        <Text className="text-[11px] font-bold text-red-600 ml-2">Remove</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>

                        {/* POLICY CONTENT TEXT EDITOR */}
                        <View className="bg-white rounded-2xl p-4 border border-slate-200 mb-3.5">
                            <View className="flex-row items-center justify-between mb-2">
                                <Text className="text-sm font-extrabold text-zinc-950">Policy Content & Clauses</Text>
                                <Text className="text-[11px] font-semibold text-slate-400">{contentInput.length} chars</Text>
                            </View>
                            <TextInput
                                className="bg-slate-50 rounded-xl border border-slate-200 p-3 text-[12.5px] leading-[18px] text-zinc-950 min-h-[260px]"
                                value={contentInput}
                                onChangeText={setContentInput}
                                multiline
                                onFocus={scrollToInput}
                                placeholder="Enter policy markdown, clauses, entitlements, and escalation rules..."
                                placeholderTextColor="#94a3b8"
                                textAlignVertical="top"
                            />
                        </View>

                        <TouchableOpacity
                            className={saving ? "bg-zinc-950 rounded-xl py-[13px] items-center justify-center opacity-60" : "bg-zinc-950 rounded-xl py-[13px] items-center justify-center"}
                            onPress={handleSavePolicy}
                            disabled={saving}
                            activeOpacity={0.8}
                        >
                            {saving ? (
                                <ActivityIndicator size="small" color="#ffffff" />
                            ) : (
                                <Text className="text-sm font-bold text-white">✓ Save & Publish Leave Policy</Text>
                            )}
                        </TouchableOpacity>

                        <View className="h-8" />
                    </ScrollView>
                </KeyboardAvoidingView>
            ) : (
                /* ================= READ MODE (SEEN BY ALL) ================= */
                <ScrollView
                    className="flex-1"
                    contentContainerClassName="p-4"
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
                    <View className="bg-white rounded-2xl p-4 border border-slate-200 mb-3.5">
                        <View className="flex-row items-center justify-between mb-2">
                            <View className="bg-sky-100 px-2 py-1 rounded-md">
                                <Text className="text-[11px] font-bold text-sky-700">{policy?.version || 'v1.0'}</Text>
                            </View>
                            {policy?.effectiveDate && (
                                <Text className="text-[11px] font-semibold text-slate-500">
                                    Effective from {policy.effectiveDate}
                                </Text>
                            )}
                        </View>

                        <Text className="text-lg font-extrabold text-zinc-950 mb-1">{policy?.title || 'Company Leave Policy'}</Text>
                        <Text className="text-[12.5px] font-medium text-slate-600 leading-[18px] mb-2">
                            Official corporate guidelines on leave allowances, manager approval tiers, and time-off SLA policies.
                        </Text>

                        {policy?.updatedByName && (
                            <Text className="text-[10.5px] font-medium text-slate-400">
                                Last updated by {policy.updatedByName} on{' '}
                                {policy.updatedAt ? new Date(policy.updatedAt).toLocaleDateString() : 'Active'}
                            </Text>
                        )}

                        {/* PDF Download / View Pill if PDF attached */}
                        {policy?.documentUrl && (
                            <TouchableOpacity
                                className="flex-row items-center bg-slate-50 rounded-xl py-2 px-2.5 mt-3 border border-slate-200 gap-2"
                                onPress={handleOpenOriginalPdf}
                                activeOpacity={0.7}
                            >
                                <Text className="text-sm">📄</Text>
                                <Text className="flex-1 text-xs font-bold text-sky-600" numberOfLines={1}>
                                    View / Download Original PDF ({policy.fileName || 'Policy Document'})
                                </Text>
                                <Text className="text-sm text-slate-500 font-extrabold">›</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    {/* Policy Body Document */}
                    <View className="bg-white rounded-2xl p-[18px] border border-slate-200 mb-4">
                        {policy?.content ? (
                            renderPolicyContent(policy.content)
                        ) : (
                            <Text className="text-[13px] text-slate-400 italic text-center my-5">
                                No leave policy details available yet.
                            </Text>
                        )}
                    </View>

                    {isSuperAdmin && (
                        <TouchableOpacity
                            className="bg-zinc-950 py-3 rounded-xl items-center justify-center"
                            onPress={() => {
                                setIsEditing(true);
                                setEditTab('type');
                            }}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[13px] font-bold text-white">✏️ Edit Company Leave Policy</Text>
                        </TouchableOpacity>
                    )}

                    <View className="h-10" />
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
            return <View key={idx} className="h-2" />;
        }

        // H1 Heading
        if (trimmed.startsWith('# ')) {
            return (
                <Text key={idx} className="text-[17px] font-extrabold text-slate-900 mt-1.5 mb-2">
                    {trimmed.replace(/^#\s+/, '')}
                </Text>
            );
        }

        // H2 Heading
        if (trimmed.startsWith('## ')) {
            return (
                <View key={idx} className="mt-3.5 mb-1.5 pb-1 border-b border-slate-100">
                    <Text className="text-[14.5px] font-extrabold text-slate-800">
                        {trimmed.replace(/^##\s+/, '')}
                    </Text>
                </View>
            );
        }

        // H3 Heading
        if (trimmed.startsWith('### ')) {
            return (
                <Text key={idx} className="text-[13px] font-bold text-slate-700 mt-2 mb-1">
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
                    <View key={idx} className="flex-row items-start mb-1 pl-1">
                        <Text className="text-[13px] text-slate-500 w-[14px] -mt-px">•</Text>
                        <Text className="flex-1 text-[12.5px] leading-[18px] text-slate-700">
                            <Text className="font-bold text-slate-900">{boldMatch[1]}</Text>
                            {boldMatch[2]}
                        </Text>
                    </View>
                );
            }

            return (
                <View key={idx} className="flex-row items-start mb-1 pl-1">
                    <Text className="text-[13px] text-slate-500 w-[14px] -mt-px">•</Text>
                    <Text className="flex-1 text-[12.5px] leading-[18px] text-slate-700">{rawItem}</Text>
                </View>
            );
        }

        // Numbered item e.g. 1.
        if (trimmed.match(/^\d+\.\s+/)) {
            const num = trimmed.match(/^\d+\./)?.[0] || '1.';
            const rawItem = trimmed.replace(/^\d+\.\s+/, '');
            const boldMatch = rawItem.match(/^\*\*(.*?)\*\*(.*)/);

            return (
                <View key={idx} className="flex-row items-start mb-1 pl-1">
                    <Text className="text-xs font-bold text-slate-500 w-[18px]">{num}</Text>
                    <Text className="flex-1 text-[12.5px] leading-[18px] text-slate-700">
                        {boldMatch ? (
                            <>
                                <Text className="font-bold text-slate-900">{boldMatch[1]}</Text>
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
            <Text key={idx} className="text-[12.5px] leading-[19px] text-slate-700 mb-1.5">
                {trimmed}
            </Text>
        );
    });
}

