// frontend/src/screens/TasksScreen.tsx
import React, { useState } from 'react';
import { StyleSheet, View, Text, ScrollView, Alert } from 'react-native';
import { colors } from '../theme/colors';
import { ActionButton } from '../components/ActionButton';

export const TasksScreen: React.FC = () => {
    const [filter, setFilter] = useState<'All' | 'Overdue' | 'In Progress'>('All');

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            <View style={styles.topRow}>
                <View>
                    <Text style={styles.title}>Task Management</Text>
                    <Text style={styles.subTitle}>My tasks & Kanban board</Text>
                </View>
                <ActionButton
                    title="+ New Task"
                    variant="primary"
                    size="md"
                    onPress={() => Alert.alert('Create Task', 'Task creation form ready for Phase 3 backend')}
                />
            </View>

            {/* Filter buttons */}
            <View style={styles.filterRow}>
                {(['All', 'Overdue', 'In Progress'] as const).map((f) => (
                    <ActionButton
                        key={f}
                        title={f}
                        variant={filter === f ? 'primary' : 'secondary'}
                        size="sm"
                        onPress={() => setFilter(f)}
                    />
                ))}
            </View>

            {/* Mock Task Cards */}
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <Text style={styles.taskCode}>PRJ014-27</Text>
                    <Text style={[styles.badge, { color: colors.danger, backgroundColor: colors.dangerBg }]}>
                        Critical
                    </Text>
                </View>
                <Text style={styles.taskTitle}>Payment gateway retry logic</Text>
                <Text style={styles.taskProject}>Client Portal Revamp • Due 28 Oct</Text>

                <View style={styles.btnRow}>
                    <ActionButton
                        title="Start Task"
                        variant="secondary"
                        size="sm"
                        style={styles.actionBtn}
                        onPress={() => Alert.alert('Action', 'Marking in-progress')}
                    />
                    <ActionButton
                        title="⏱ Log Time"
                        variant="outline"
                        size="sm"
                        style={styles.actionBtn}
                        onPress={() => Alert.alert('Action', 'Log 0.25h increments')}
                    />
                    <ActionButton
                        title="Mark Done"
                        variant="primary"
                        size="sm"
                        style={styles.actionBtn}
                        onPress={() => Alert.alert('Action', 'Marking task complete')}
                    />
                </View>
            </View>

            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <Text style={styles.taskCode}>PRJ014-30</Text>
                    <Text style={[styles.badge, { color: colors.warning, backgroundColor: colors.warningBg }]}>
                        Medium
                    </Text>
                </View>
                <Text style={styles.taskTitle}>API contract for reports UI</Text>
                <Text style={styles.taskProject}>Standalone • Due 30 Oct</Text>

                <View style={styles.btnRow}>
                    <ActionButton
                        title="Submit for Review"
                        variant="secondary"
                        size="sm"
                        style={styles.actionBtn}
                        onPress={() => Alert.alert('Action', 'Submitted to Reviewer')}
                    />
                    <ActionButton
                        title="⏱ Log Time"
                        variant="outline"
                        size="sm"
                        style={styles.actionBtn}
                        onPress={() => Alert.alert('Action', 'Log time dialog')}
                    />
                </View>
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        padding: 16,
        paddingBottom: 40,
    },
    topRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    subTitle: {
        fontSize: 13,
        color: colors.textMuted,
        marginTop: 2,
    },
    filterRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 16,
    },
    card: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        padding: 14,
        marginBottom: 12,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },
    taskCode: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.primary,
    },
    badge: {
        fontSize: 11,
        fontWeight: '700',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    taskTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    taskProject: {
        fontSize: 13,
        color: colors.textSecondary,
        marginTop: 4,
        marginBottom: 12,
    },
    btnRow: {
        flexDirection: 'row',
        gap: 8,
    },
    actionBtn: {
        flex: 1,
    },
});
