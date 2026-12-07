
import { logger } from "@lib/utils/logger";
import { FluxDispatcher } from "@metro/common";
import moment from "moment";

function onDispatch({ locale }: { locale: string; }) {
    try {
        moment.locale(locale.toLowerCase());
    } catch (e) {
        logger.error("Failed to fix timestamps...", e);
    }

    FluxDispatcher.unsubscribe("I18N_LOAD_SUCCESS", onDispatch);
}

export default () => {
    FluxDispatcher.subscribe("I18N_LOAD_SUCCESS", onDispatch);
};
