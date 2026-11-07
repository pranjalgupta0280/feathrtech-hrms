import React, { useState } from 'react';
import { StyleSheet, View, Text, TouchableOpacity } from 'react-native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import HomeScreen from './HomeScreen';
import LeaveScreen from './LeaveScreen';
import CompanyCalendarScreen from './CompanyCalendarScreen';
import KanbanBoardScreen from './KanbanBoardScreen';
import MoreScreen from './MoreScreen';

export type MainTabName = 'Home' | 'Leave' | 'Calendar' | 'Tasks' | 'More';

export default function MainTabsScreen({ navigation, route }: { navigation: any; route?: any }) {
    const initialTab = route?.params?.initialTab || 'Home';
    const [activeTab, setActiveTab] = useState<MainTabName>(initialTab);

    return (
        <View style={styles.container}>
            {/* Active Screen View */}
            <View style={styles.screenArea}>
                {activeTab === 'Home' && (
                    <HomeScreen
                        navigation={navigation}
                        onTabSelect={(tab) => setActiveTab(tab)}
                    />
                )}
                {activeTab === 'Leave' && (
                    <LeaveScreen navigation={navigation} />
                )}
                {activeTab === 'Calendar' && (
                    <CompanyCalendarScreen navigation={navigation} />
                )}
                {activeTab === 'Tasks' && (
                    <KanbanBoardScreen navigation={navigation} />
                )}
                {activeTab === 'More' && (
                    <MoreScreen navigation={navigation} />
                )}
            </View>

            {/* Bottom Tab Bar (Pixel-perfect match to design spec) */}
            <View style={styles.tabBar}>
                {/* 1. Home */}
                <TouchableOpacity
                    style={styles.tabItem}
                    onPress={() => setActiveTab('Home')}
                    activeOpacity={0.7}
                >
                    <Svg
                        width={22}
                        height={22}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke={activeTab === 'Home' ? '#0284c7' : '#64748b'}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <Path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                        <Path d="M9 22V12h6v10" />
                    </Svg>
                    <Text style={[styles.tabLabel, activeTab === 'Home' && styles.tabLabelActive]}>
                        Home
                    </Text>
                </TouchableOpacity>

                {/* 2. Leave */}
                <TouchableOpacity
                    style={styles.tabItem}
                    onPress={() => setActiveTab('Leave')}
                    activeOpacity={0.7}
                >
                    <Svg
                        width={22}
                        height={22}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke={activeTab === 'Leave' ? '#0284c7' : '#64748b'}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <Rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                        <Path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4" />
                    </Svg>
                    <Text style={[styles.tabLabel, activeTab === 'Leave' && styles.tabLabelActive]}>
                        Leave
                    </Text>
                </TouchableOpacity>

                {/* 3. Calendar */}
                <TouchableOpacity
                    style={styles.tabItem}
                    onPress={() => setActiveTab('Calendar')}
                    activeOpacity={0.7}
                >
                    <Svg
                        width={22}
                        height={22}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke={activeTab === 'Calendar' ? '#0284c7' : '#64748b'}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <Rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                        <Path d="M16 2v4M8 2v4M3 10h18" />
                    </Svg>
                    <Text style={[styles.tabLabel, activeTab === 'Calendar' && styles.tabLabelActive]}>
                        Calendar
                    </Text>
                </TouchableOpacity>

                {/* 4. Tasks */}
                <TouchableOpacity
                    style={styles.tabItem}
                    onPress={() => setActiveTab('Tasks')}
                    activeOpacity={0.7}
                >
                    <Svg
                        width={22}
                        height={22}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke={activeTab === 'Tasks' ? '#0284c7' : '#64748b'}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <Path d="M9 11l3 3L22 4" />
                        <Path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                    </Svg>
                    <Text style={[styles.tabLabel, activeTab === 'Tasks' && styles.tabLabelActive]}>
                        Tasks
                    </Text>
                </TouchableOpacity>

                {/* 5. More */}
                <TouchableOpacity
                    style={styles.tabItem}
                    onPress={() => setActiveTab('More')}
                    activeOpacity={0.7}
                >
                    <Svg
                        width={22}
                        height={22}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke={activeTab === 'More' ? '#0284c7' : '#64748b'}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <Circle cx="12" cy="12" r="1.5" fill={activeTab === 'More' ? '#0284c7' : '#64748b'} />
                        <Circle cx="19" cy="12" r="1.5" fill={activeTab === 'More' ? '#0284c7' : '#64748b'} />
                        <Circle cx="5" cy="12" r="1.5" fill={activeTab === 'More' ? '#0284c7' : '#64748b'} />
                    </Svg>
                    <Text style={[styles.tabLabel, activeTab === 'More' && styles.tabLabelActive]}>
                        More
                    </Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    screenArea: {
        flex: 1,
    },
    tabBar: {
        flexDirection: 'row',
        backgroundColor: '#ffffff',
        borderTopWidth: 1,
        borderColor: '#e2e8f0',
        paddingVertical: 8,
        paddingBottom: 16,
    },
    tabItem: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
    },
    tabLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
    },
    tabLabelActive: {
        color: '#0284c7',
        fontWeight: '700',
    },
});

