import type {AgentDefinition} from '@codesoul-co/ditto/runtime';

export const AUTOMATION_PROGRESS_CONTROLLER_VERSION='automation-progress-controller-v2';
export interface AutomationProgressPolicy{
 readonly failureThreshold?:number;readonly maxAudits?:number;readonly verifyCompletion?:boolean;
 readonly compactRepeatedFailures?:boolean;
}

/** Historical experiment entry point. Its archived graphs depended on a local Worker. */
export function automationProgressController(_policy:AutomationProgressPolicy={}):AgentDefinition{
 throw Error('Historical Automation progress controller is retired. Use the native baseline for new runs or the archived source snapshot to reproduce old runs.');
}
