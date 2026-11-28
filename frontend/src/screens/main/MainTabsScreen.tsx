import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Animated } from 'react-native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import HomeScreen from './HomeScreen';
import LeaveScreen from '../leaves/LeaveScreen';
import CompanyCalendarScreen from '../calendar/CompanyCalendarScreen';
import KanbanBoardScreen from '../tasks/KanbanBoardScreen';
import MoreScreen from './MoreScreen';

export type MainTabName = 'Home' | 'Leave' | 'Calendar' | 'Tasks' | 'More';

export default function MainTabsScreen({ navigation, route }: { navigation: any; route?: any }) {
    const initialTab: MainTabName = route?.params?.initialTab || 'Home';
    const [activeTab, setActiveTab] = useState<MainTabName>(initialTab);
    const [visitedTabs, setVisitedTabs] = useState<Record<MainTabName, boolean>>(() => ({
        Home: true,
        Leave: initialTab === 'Leave',
        Calendar: initialTab === 'Calendar',
        Tasks: initialTab === 'Tasks',
        More: initialTab === 'More',
    }));

    const fadeAnim = useRef(new Animated.Value(1)).current;

    const handleTabSelect = (tab: MainTabName) => {
        if (tab === activeTab) return;
        setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
        fadeAnim.setValue(0.7);
        setActiveTab(tab);
        Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 120,
            useNativeDriver: true,
        }).start();
    };

    useEffect(() => {
        if (route?.params?.initialTab) {
            handleTabSelect(route.params.initialTab);
        }
    }, [route?.params?.initialTab, route?.params?.timestamp]);

    return (
        <View className="flex-1 bg-[#f8fafc]">
            {/* Active Screen View with Keep-Alive for 60fps instant transitions */}
            <Animated.View style={[styles.screenArea, { opacity: fadeAnim }]}>
                <View
                    style={[
                        styles.tabPane,
                        { display: activeTab === 'Home' ? 'flex' : 'none' },
                    ]}
                >
                    <HomeScreen
                        navigation={navigation}
                        onTabSelect={(tab: any) => handleTabSelect(tab as MainTabName)}
                    />
                </View>

                {visitedTabs.Leave && (
                    <View
                        style={[
                            styles.tabPane,
                            { display: activeTab === 'Leave' ? 'flex' : 'none' },
                        ]}
                    >
                        <LeaveScreen
                            navigation={navigation}
                            onTabSelect={(tab: any) => handleTabSelect(tab as MainTabName)}
                        />
                    </View>
                )}

                {visitedTabs.Calendar && (
                    <View
                        style={[
                            styles.tabPane,
                            { display: activeTab === 'Calendar' ? 'flex' : 'none' },
                        ]}
                    >
                        <CompanyCalendarScreen
                            navigation={navigation}
                            onTabSelect={(tab: any) => handleTabSelect(tab as MainTabName)}
                        />
                    </View>
                )}

                {visitedTabs.Tasks && (
                    <View
                        style={[
                            styles.tabPane,
                            { display: activeTab === 'Tasks' ? 'flex' : 'none' },
                        ]}
                    >
                        <KanbanBoardScreen
                            navigation={navigation}
                            onTabSelect={(tab: any) => handleTabSelect(tab as MainTabName)}
                        />
                    </View>
                )}

                {visitedTabs.More && (
                    <View
                        style={[
                            styles.tabPane,
                            { display: activeTab === 'More' ? 'flex' : 'none' },
                        ]}
                    >
                        <MoreScreen
                            navigation={navigation}
                            onTabSelect={(tab: any) => handleTabSelect(tab as MainTabName)}
                        />
                    </View>
                )}
            </Animated.View>

            {/* Bottom Tab Bar (Pixel-perfect match to design spec) */}
            <View className="flex-row bg-[#ffffff] border-t border-[#e2e8f0] py-2 pb-4">
                {/* 1. Home */}
                <TouchableOpacity
                    className="flex-1 items-center justify-center gap-[3px]"
                    onPress={() => handleTabSelect('Home')}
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
                    className="flex-1 items-center justify-center gap-[3px]"
                    onPress={() => handleTabSelect('Leave')}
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
                    className="flex-1 items-center justify-center gap-[3px]"
                    onPress={() => handleTabSelect('Calendar')}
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
                    className="flex-1 items-center justify-center gap-[3px]"
                    onPress={() => handleTabSelect('Tasks')}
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
                    className="flex-1 items-center justify-center gap-[3px]"
                    onPress={() => handleTabSelect('More')}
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
    tabPane: {
        flex: 1,
        width: '100%',
        height: '100%',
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

