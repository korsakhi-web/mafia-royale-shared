namespace MafiaRoyale {
  export namespace Rooms {

    export const ScenarioPhaseTypes = {
      INTRO_DAY: "intro_day",
      DAY: "day",
      INTRO_NIGHT: "intro_night",
      NIGHT: "night",
      VOTING: "voting",
      DEFENSE: "defense",
      LAST_WILL: "last_will",
      CHAOS_DAY: "chaos_day",
      PRISON: "prison",
      CUSTOM: "custom"
    };

    export const ScenarioDisconnectPolicies = {
      DAY: "day",
      NIGHT: "night",
      NONE: "none"
    };

    export interface ScenarioTransitionCondition {
      type: string;
      value?: string | number | boolean;
    }

    export interface ScenarioTransition {
      id: string;
      targetPhaseId: string;
      condition: ScenarioTransitionCondition;
    }

    export interface ScenarioPhase {
      id: string;
      type: string;
      durationSettingKey: string | null;
      disconnectPolicy: string;
      transitions: ScenarioTransition[];
      revealTeammates: boolean;
      allowVoting: boolean;
      mafiaTeamVisibility: boolean;
      allowedActions: string[];
    }

    export const ScenarioRuntimeStatuses = {
      RUNNING: "running",
      COMPLETED: "completed"
    };

    export interface ScenarioRuntime {
      status: string;
      currentPhaseId: string;
      roundNumber: number;
      phaseStartedAt: number;
      phaseEndsAt: number | null;
      transitionCount: number;
    }

    export interface ScenarioDefinition {
      id: string;
      version: number;
      name: string;
      startPhaseId: string;
      endPhaseIds: string[];
      phases: ScenarioPhase[];
    }

    export function validateScenario(
      scenario: ScenarioDefinition
    ): boolean {
      if (
        !scenario ||
        !isValidScenarioIdentifier(scenario.id) ||
        !isValidScenarioName(scenario.name) ||
        typeof scenario.version !== "number" ||
        Math.floor(scenario.version) !== scenario.version ||
        scenario.version < 1 ||
        !isValidScenarioIdentifier(scenario.startPhaseId) ||
        !Array.isArray(scenario.endPhaseIds) ||
        scenario.endPhaseIds.length === 0 ||
        !Array.isArray(scenario.phases) ||
        scenario.phases.length === 0
      ) {
        return false;
      }

      var phaseIds: string[] = [];
      var transitionIds: string[] = [];

      for (var i = 0; i < scenario.phases.length; i++) {
        var phase = scenario.phases[i];

        if (
          !phase ||
          !isValidScenarioIdentifier(phase.id) ||
          !isValidScenarioPhaseType(phase.type) ||
          !isValidScenarioDurationSettingKey(phase.durationSettingKey) ||
          !isValidScenarioDisconnectPolicy(phase.disconnectPolicy) ||
          !Array.isArray(phase.transitions) ||
          !Array.isArray(phase.allowedActions) ||
          typeof phase.revealTeammates !== "boolean" ||
          typeof phase.allowVoting !== "boolean" ||
          typeof phase.mafiaTeamVisibility !== "boolean" ||
          phaseIds.indexOf(phase.id) !== -1
        ) {
          return false;
        }

        phaseIds.push(phase.id);

        var actionIds: string[] = [];
        for (var actionIndex = 0; actionIndex < phase.allowedActions.length; actionIndex++) {
          var actionId = phase.allowedActions[actionIndex];
          if (
            !isValidScenarioIdentifier(actionId) ||
            actionIds.indexOf(actionId) !== -1
          ) {
            return false;
          }
          actionIds.push(actionId);
        }

        for (var transitionIndex = 0; transitionIndex < phase.transitions.length; transitionIndex++) {
          var transition = phase.transitions[transitionIndex];

          if (
            !transition ||
            !isValidScenarioIdentifier(transition.id) ||
            !isValidScenarioIdentifier(transition.targetPhaseId) ||
            !isValidScenarioTransitionCondition(transition.condition) ||
            transitionIds.indexOf(transition.id) !== -1
          ) {
            return false;
          }

          transitionIds.push(transition.id);
        }
      }

      if (phaseIds.indexOf(scenario.startPhaseId) === -1) {
        return false;
      }

      var endPhaseIdsSeen: string[] = [];
      for (var endIndex = 0; endIndex < scenario.endPhaseIds.length; endIndex++) {
        var endPhaseId = scenario.endPhaseIds[endIndex];
        if (
          !isValidScenarioIdentifier(endPhaseId) ||
          phaseIds.indexOf(endPhaseId) === -1 ||
          endPhaseIdsSeen.indexOf(endPhaseId) !== -1
        ) {
          return false;
        }
        endPhaseIdsSeen.push(endPhaseId);
      }

      for (var phaseIndex = 0; phaseIndex < scenario.phases.length; phaseIndex++) {
        var currentPhase = scenario.phases[phaseIndex];
        var isEndPhase = endPhaseIdsSeen.indexOf(currentPhase.id) !== -1;

        if (isEndPhase && currentPhase.transitions.length !== 0) {
          return false;
        }

        if (!isEndPhase && currentPhase.transitions.length === 0) {
          return false;
        }

        for (var edgeIndex = 0; edgeIndex < currentPhase.transitions.length; edgeIndex++) {
          if (phaseIds.indexOf(currentPhase.transitions[edgeIndex].targetPhaseId) === -1) {
            return false;
          }
        }
      }

      var reachablePhaseIds: string[] = [scenario.startPhaseId];
      var changed = true;

      while (changed) {
        changed = false;

        for (var reachableIndex = 0; reachableIndex < scenario.phases.length; reachableIndex++) {
          var reachablePhase = scenario.phases[reachableIndex];
          if (reachablePhaseIds.indexOf(reachablePhase.id) === -1) {
            continue;
          }

          for (var reachableEdgeIndex = 0; reachableEdgeIndex < reachablePhase.transitions.length; reachableEdgeIndex++) {
            var reachableTarget = reachablePhase.transitions[reachableEdgeIndex].targetPhaseId;
            if (reachablePhaseIds.indexOf(reachableTarget) === -1) {
              reachablePhaseIds.push(reachableTarget);
              changed = true;
            }
          }
        }
      }

      if (reachablePhaseIds.length !== scenario.phases.length) {
        return false;
      }

      var canReachEndIds: string[] = endPhaseIdsSeen.slice();
      changed = true;

      while (changed) {
        changed = false;

        for (var reverseIndex = 0; reverseIndex < scenario.phases.length; reverseIndex++) {
          var reversePhase = scenario.phases[reverseIndex];
          if (canReachEndIds.indexOf(reversePhase.id) !== -1) {
            continue;
          }

          for (var reverseEdgeIndex = 0; reverseEdgeIndex < reversePhase.transitions.length; reverseEdgeIndex++) {
            if (canReachEndIds.indexOf(reversePhase.transitions[reverseEdgeIndex].targetPhaseId) !== -1) {
              canReachEndIds.push(reversePhase.id);
              changed = true;
              break;
            }
          }
        }
      }

      return canReachEndIds.length === scenario.phases.length;
    }

    var scenarioCatalog: ScenarioDefinition[] = [];

    export function registerScenario(
      scenario: ScenarioDefinition
    ): void {
      if (!validateScenario(scenario)) {
        throw new Error("Invalid scenario definition");
      }

      for (var i = 0; i < scenarioCatalog.length; i++) {
        if (scenarioCatalog[i].id === scenario.id) {
          throw new Error("Scenario ID is already registered");
        }
      }

      scenarioCatalog.push(
        JSON.parse(JSON.stringify(scenario)) as ScenarioDefinition
      );
    }

    export function listAvailableScenarios(): ScenarioDefinition[] {
      return JSON.parse(
        JSON.stringify(scenarioCatalog)
      ) as ScenarioDefinition[];
    }

    export function getScenarioById(
      scenarioId: string
    ): ScenarioDefinition | null {
      for (var i = 0; i < scenarioCatalog.length; i++) {
        if (scenarioCatalog[i].id === scenarioId) {
          return JSON.parse(
            JSON.stringify(scenarioCatalog[i])
          ) as ScenarioDefinition;
        }
      }

      return null;
    }

    export function isValidScenarioPhaseType(type: string): boolean {
      return type === ScenarioPhaseTypes.INTRO_DAY ||
        type === ScenarioPhaseTypes.DAY ||
        type === ScenarioPhaseTypes.INTRO_NIGHT ||
        type === ScenarioPhaseTypes.NIGHT ||
        type === ScenarioPhaseTypes.VOTING ||
        type === ScenarioPhaseTypes.DEFENSE ||
        type === ScenarioPhaseTypes.LAST_WILL ||
        type === ScenarioPhaseTypes.CHAOS_DAY ||
        type === ScenarioPhaseTypes.PRISON ||
        type === ScenarioPhaseTypes.CUSTOM;
    }

    export function isValidScenarioDisconnectPolicy(policy: string): boolean {
      return policy === ScenarioDisconnectPolicies.DAY ||
        policy === ScenarioDisconnectPolicies.NIGHT ||
        policy === ScenarioDisconnectPolicies.NONE;
    }

    export function isValidScenarioTransitionCondition(
      condition: ScenarioTransitionCondition
    ): boolean {
      if (
        !condition ||
        !isValidScenarioIdentifier(condition.type)
      ) {
        return false;
      }

      if (typeof condition.value === "undefined") {
        return true;
      }

      return typeof condition.value === "string" ||
        typeof condition.value === "number" && isFinite(condition.value) ||
        typeof condition.value === "boolean";
    }

    function isValidScenarioDurationSettingKey(key: string | null): boolean {
      return key === null ||
        key === "introDaySeconds" ||
        key === "daySeconds" ||
        key === "citizenNightSeconds" ||
        key === "mafiaNightSeconds" ||
        key === "chaosDaySeconds" ||
        key === "defenseSeconds" ||
        key === "lastWillSeconds";
    }

    function isValidScenarioIdentifier(value: string): boolean {
      return typeof value === "string" &&
        /^[a-z][a-z0-9_]{0,39}$/.test(value);
    }

    function isValidScenarioName(value: string): boolean {
      return typeof value === "string" &&
        value.trim().length > 0 &&
        value.length <= 80;
    }

  }
}
