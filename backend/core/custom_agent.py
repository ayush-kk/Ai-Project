"""
Base Agent class implementation for the ECO-route-AI system.
Provides foundation for all specialized agents in the system.
"""

from typing import List, Optional, Dict, Any
from backend.tools.base import Tool
from typing import List, Dict, Any, Optional, Callable, Union
import json
import time
from datetime import datetime

class AguiMessage:
    """
    Representation of a message in the AGUI protocol.
    This allows agents to communicate their thought process and state
    to the frontend visualization.
    """
    def __init__(
        self,
        agent_name: str,
        message_type: str,
        content: str,
        step_id: Optional[int] = None,
        timestamp: Optional[float] = None
    ):
        self.agent_name = agent_name
        self.message_type = message_type  # 'thinking', 'action', 'result', 'status'
        self.content = content
        self.step_id = step_id or 0
        self.timestamp = timestamp or time.time()

    def to_dict(self) -> Dict[str, Any]:
        """Convert the AGUI message to a dictionary representation."""
        return {
            "agent_name": self.agent_name,
            "message_type": self.message_type,
            "content": self.content,
            "step_id": self.step_id,
            "timestamp": self.timestamp
        }
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> 'AguiMessage':
        """Create an AguiMessage from a dictionary representation."""
        return cls(
            agent_name=data.get("agent_name", "Unknown"),
            message_type=data.get("message_type", "thinking"),
            content=data.get("content", ""),
            step_id=data.get("step_id", 0),
            timestamp=data.get("timestamp", time.time())
        )


class Agent:
    """
    Base class for all agents in the system.
    Provides common functionality including AGUI protocol support.
    """
    
    def __init__(
        self,
        name: str,
        goal: str,
        tools: List[Tool] = None
    ):
        """
        Initialize a new agent with basic properties.
        
        Args:
            name: Descriptive name of the agent
            goal: The primary objective of this agent
            tools: List of tools this agent can use
        """
        self.name = name
        self.goal = goal
        self.tools = tools or []
        self.agui_enabled = True
        self.agui_messages: List[AguiMessage] = []
        self.execution_start_time = None
        self.execution_end_time = None
        self.status = "idle"  # idle, running, completed, failed
        self.history = []
        
    def add_tool(self, tool: Tool) -> None:
        """
        Add a tool to the agent's toolkit.
        
        Args:
            tool: Tool instance to be added
        """
        self.tools.append(tool)
        
    def get_tools(self) -> List[Tool]:
        """
        Get all tools available to this agent.
        
        Returns:
            List of Tool objects
        """
        return self.tools
        
    def run_tool(self, tool_name: str, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Run a specific tool by name with the provided input data.
        
        Args:
            tool_name: Name of the tool to run
            input_data: Dictionary of input parameters for the tool
            
        Returns:
            Dictionary containing the tool's output
            
        Raises:
            ValueError: If the tool is not found in the agent's toolkit
        """
        for tool in self.tools:
            if tool.name == tool_name:
                result = tool.run(input_data)
                self._record_tool_use(tool_name, input_data, result)
                return result
                
        raise ValueError(f"Tool '{tool_name}' not found in {self.name}'s toolkit")
    
    def _record_tool_use(self, tool_name: str, input_data: Dict[str, Any], output: Dict[str, Any]) -> None:
        """
        Record tool usage in the agent's history.
        
        Args:
            tool_name: Name of the tool used
            input_data: Input provided to the tool
            output: Result returned by the tool
        """
        self.history.append({
            "tool": tool_name,
            "input": input_data,
            "output": output
        })
    
    async def run(self, **kwargs) -> Any:
        """
        Abstract method that should be implemented by subclasses.
        This is the main execution method of the agent.
        
        Args:
            **kwargs: Variable keyword arguments specific to each agent type
            
        Returns:
            The result of the agent's execution
        """
        raise NotImplementedError("Subclasses must implement the run method")
        
    def get_history(self) -> List[Dict[str, Any]]:
        """
        Get the agent's execution history.
        
        Returns:
            List of dictionaries containing tool usage history
        """
        return self.history
    
    async def _run_with_agui(self, *args, **kwargs) -> Any:
        """
        Wrapper method that adds AGUI protocol support to the run method.
        """
        self.execution_start_time = time.time()
        self.status = "running"
        self.add_agui_message("status", f"Agent {self.name} started execution")
        
        try:
            # Run the actual agent logic
            result = await self.run(*args, **kwargs)
            
            self.status = "completed"
            self.execution_end_time = time.time()
            execution_time = self.execution_end_time - self.execution_start_time
            self.add_agui_message(
                "status", 
                f"Agent {self.name} completed successfully in {execution_time:.2f}s"
            )
            return result
        except Exception as e:
            self.status = "failed"
            self.execution_end_time = time.time()
            self.add_agui_message("status", f"Agent {self.name} failed: {str(e)}")
            raise
    
    def add_agui_message(self, message_type: str, content: str, step_id: Optional[int] = None) -> None:
        """
        Add a message to the AGUI protocol message queue.
        """
        if not self.agui_enabled:
            return
            
        message = AguiMessage(
            agent_name=self.name,
            message_type=message_type,
            content=content,
            step_id=step_id,
            timestamp=time.time()
        )
        self.agui_messages.append(message)
    
    def get_agui_messages(self) -> List[Dict[str, Any]]:
        """
        Get all AGUI protocol messages as a list of dictionaries.
        """
        return [message.to_dict() for message in self.agui_messages]
    
    def clear_agui_messages(self) -> None:
        """
        Clear all AGUI protocol messages.
        """
        self.agui_messages = []

    def set_agui_enabled(self, enabled: bool) -> None:
        """
        Enable or disable AGUI protocol support.
        """
        self.agui_enabled = enabled
    
    def get_status(self) -> Dict[str, Any]:
        """
        Get the agent's current status as a dictionary.
        """
        return {
            "name": self.name,
            "status": self.status,
            "start_time": self.execution_start_time,
            "end_time": self.execution_end_time,
            "execution_time": (self.execution_end_time - self.execution_start_time) 
                              if self.execution_start_time and self.execution_end_time 
                              else None
        }