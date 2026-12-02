import { PANDACORD_ICON } from "@shared/pandacord";

export function PandacordSettingsIcon(props: { className?: string; }) {
    return <img src={PANDACORD_ICON} width={20} height={20} className={props.className} alt="Pandacord" />;
}
