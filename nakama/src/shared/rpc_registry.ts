namespace MafiaRoyale {
  export namespace Shared {
    export function registerRpcHandlers(
      initializer: nkruntime.Initializer,
      handlers: Array<{
        id: string;
        handler: nkruntime.RpcFunction;
      }>
    ): void {
      for (var i = 0; i < handlers.length; i++) {
        initializer.registerRpc(
          handlers[i].id,
          handlers[i].handler
        );
      }
    }
  }
}
