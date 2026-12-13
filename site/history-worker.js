import {firstCoastMilestones} from "./history-events.js";

self.onmessage=({data})=>self.postMessage(firstCoastMilestones(data));
