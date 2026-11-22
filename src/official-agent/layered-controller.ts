import type {AgentDefinition} from '@codesoul-co/ditto/runtime';

export const AUTOMATION_LAYERED_CONTROLLER_VERSION='automation-layered-controller-v10';
export interface AutomationLayeredPolicy{readonly failureThreshold?:number;readonly maxAudits?:number;readonly maxProtocolFailures?:number;readonly inspectMutations?:boolean;}

/** Historical experiment entry point. Its archived graphs depended on a local Worker. */
export function automationLayeredController(_policy:AutomationLayeredPolicy={}):AgentDefinition{
 throw Error('Historical Automation layered controller is retired. Use the native baseline for new runs or the archived source snapshot to reproduce old runs.');
}
