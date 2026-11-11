import { createContext, useContext } from 'react';

// @forge:code
// id: verification_execution_context
// name: Verification Execution Context
// description: Configure whether verification surfaces include execution information.
// component: component:dashboard_workbench
// @forge:end
/** Mapping surfaces can be embedded without execution status or diagnostics. */
export const VerificationExecutionContext = createContext(true);
export const useVerificationExecution = () => useContext(VerificationExecutionContext);
