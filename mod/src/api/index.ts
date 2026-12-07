/*
 * Vencord, a modification for Discord's desktop app
 * Copyright (c) 2022 Vendicated and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import * as $AudioPlayer from "./AudioPlayer";
import * as $Badges from "./Badges";
import * as $ChatButtons from "./ChatButtons";
import * as $Commands from "./Commands";
import * as $ContextMenu from "./ContextMenu";
import * as $DataStore from "./datastore";
import * as $HeaderBar from "./HeaderBar";
import * as $MemberListDecorators from "./MemberListDecorators";
import * as $MessageAccessories from "./MessageAccessories";
import * as $MessageDecorations from "./MessageDecorations";
import * as $MessageEventsAPI from "./MessageEvents";
import * as $MessagePopover from "./MessagePopover";
import * as $MessageUpdater from "./MessageUpdater";
import * as $NicknameIcons from "./NicknameIcons";
import * as $Notices from "./Notices";
import * as $Notifications from "./notifications";
import * as $UserArea from "./UserArea";
export * as PluginManager from "./PluginManager";
import * as $ProfileCollections from "./ProfileCollections";
import * as $ProfileSections from "./ProfileSections";
import * as $ServerList from "./ServerList";
import * as $Settings from "./Settings";
import * as $Styles from "./Styles";
import * as $SurfaceClasses from "./SurfaceClasses";
import * as $Themes from "./Themes";
import * as $UserSettings from "./UserSettings";

export const MessageEvents = $MessageEventsAPI;

export const Notices = $Notices;

export const Commands = $Commands;

export const DataStore = $DataStore;

export const MessageAccessories = $MessageAccessories;

export const MessagePopover = $MessagePopover;

export const Badges = $Badges;

export const ServerList = $ServerList;

export const SurfaceClasses = $SurfaceClasses;

export const MessageDecorations = $MessageDecorations;

export const MemberListDecorators = $MemberListDecorators;

export const Settings = $Settings;

export const Styles = $Styles;

export const Notifications = $Notifications;

export const ContextMenu = $ContextMenu;

export const ChatButtons = $ChatButtons;

export const HeaderBar = $HeaderBar;

export const MessageUpdater = $MessageUpdater;

export const UserSettings = $UserSettings;

export const Themes = $Themes;

export const NicknameIcons = $NicknameIcons;

export const AudioPlayer = $AudioPlayer;

export const UserArea = $UserArea;

export const isEquicord = true;

export const ProfileCollections = $ProfileCollections;

export const ProfileSections = $ProfileSections;
