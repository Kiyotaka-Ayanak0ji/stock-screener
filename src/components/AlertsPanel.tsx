import { Bell, Trash2, X } from "lucide-react";
import { useStocks } from "@/contexts/StockContext";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion, AnimatePresence } from "framer-motion";

const AlertsPanel = () => {
  const { triggeredAlerts, clearAlert, clearAllAlerts, priceTriggers } = useStocks();
  const activeTriggerCount = Object.keys(priceTriggers).length;
  const priceAlertCount = triggeredAlerts.length;

  const formatTime = (date: Date) => {
    const d = new Date(date);
    return d.toLocaleString("en-IN", {
      day: "2-digit", month: "short", hour: "2-digit",
      minute: "2-digit", second: "2-digit", hour12: true,
    });
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="rounded-full h-9 w-9 relative"
          title="Price alerts"
        >
          <Bell className="h-4 w-4" />
          {priceAlertCount > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center"
            >
              {priceAlertCount > 9 ? "9+" : priceAlertCount}
            </motion.span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[340px] p-0" align="end">
        <div className="p-3 pb-2 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-foreground">Price alerts</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {activeTriggerCount} trigger{activeTriggerCount !== 1 ? "s" : ""} · {priceAlertCount} alert{priceAlertCount !== 1 ? "s" : ""}
            </p>
          </div>
          {priceAlertCount > 0 && (
            <Button size="sm" variant="ghost" className="text-xs gap-1 h-6 px-2" onClick={clearAllAlerts}>
              <Trash2 className="h-3 w-3" />
              Clear
            </Button>
          )}
        </div>
        <div className="border-t border-border" />
        <ScrollArea className="max-h-72">
          {priceAlertCount === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              <Bell className="h-8 w-8 mx-auto mb-2 opacity-20" />
              <p className="text-xs">No price alerts</p>
              <p className="text-[10px] mt-1 opacity-60">Set triggers in the table</p>
            </div>
          ) : (
            <div className="p-2 space-y-1">
              <AnimatePresence>
                {triggeredAlerts.map(alert => (
                  <motion.div
                    key={alert.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    className="flex items-start justify-between p-2 rounded-lg hover:bg-muted/50 transition-colors group"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-mono">
                          {alert.ticker}
                        </Badge>
                        <span className="text-xs font-mono text-primary font-semibold">
                          ₹{alert.hitPrice.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        Target: ₹{alert.triggerPrice.toLocaleString("en-IN", { minimumFractionDigits: 2 })} · {formatTime(alert.timestamp)}
                      </p>
                    </div>
                    <Button
                      size="icon" variant="ghost"
                      className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-loss"
                      onClick={() => clearAlert(alert.id)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
};

export default AlertsPanel;
