/**
 * Workflow Serializer - Convert workflows to/from YAML
 */

import YAML from 'yaml';
import type { Workflow, SwarmWorkflow } from '../types/index.js';

export class WorkflowSerializer {
  /**
   * Serialize workflow to YAML
   */
  toYaml(workflow: Workflow | SwarmWorkflow): string {
    const doc = new YAML.Document();
    
    // Convert workflow to plain object
    const workflowObj = JSON.parse(JSON.stringify(workflow, (key, value) => {
      // Handle Date objects
      if (value instanceof Date) {
        return value.toISOString();
      }
      return value;
    }));

    return YAML.stringify(workflowObj, {
      indent: 2,
      lineWidth: 0, // Don't wrap lines
    });
  }

  /**
   * Parse workflow from YAML
   */
  fromYaml(yaml: string): Workflow {
    const parsed = YAML.parse(yaml);
    return parsed as Workflow;
  }

  /**
   * Parse workflow from JSON
   */
  fromJson(json: string): Workflow {
    return JSON.parse(json) as Workflow;
  }

  /**
   * Serialize workflow to JSON
   */
  toJson(workflow: Workflow | SwarmWorkflow): string {
    return JSON.stringify(workflow, null, 2);
  }
}

export default WorkflowSerializer;
